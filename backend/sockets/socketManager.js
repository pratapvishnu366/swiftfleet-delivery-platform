const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { User, Partner, Order, PartnerLocation } = require('../models');
const { isValidCoordinates, calculateDistanceKm, estimateDeliveryMinutes } = require('../utils/geo');
const { ORDER_STATUS, TERMINAL_STATUSES } = require('../utils/orderLifecycle');

let ioInstance = null;
const lastLocationEmitByUser = new Map();

const TRACKABLE_DELIVERY_STATUSES = [
  ORDER_STATUS.ASSIGNED,
  ORDER_STATUS.PICKED_UP,
  ORDER_STATUS.IN_TRANSIT,
];

function resetLocationThrottle() {
  lastLocationEmitByUser.clear();
}

function initSocketServer(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: config.clientUrls,
      credentials: true,
    },
    pingTimeout: 25000,
    pingInterval: 20000,
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers.authorization?.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7).trim()
          : null);

      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, config.jwtSecret);
      if (decoded.type && decoded.type !== 'access') {
        return next(new Error('Invalid access token'));
      }
      const user = await User.findById(decoded.sub);
      if (!user || user.status === 'suspended' || (user.tokenVersion || 0) !== (decoded.tv || 0)) {
        return next(new Error('Unauthorized socket connection'));
      }

      socket.user = user;
      next();
    } catch {
      next(new Error('Invalid authentication token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const userId = socket.user._id.toString();
    const role = socket.user.role;

    socket.join(`user:${userId}`);
    socket.join(`role:${role}`);

    socket.on('join_order_room', async (orderId, ack) => {
      try {
        if (!orderId) return ack?.({ ok: false, message: 'Order ID required' });
        const order = await Order.findById(orderId).select(
          'businessUserId assignedPartnerUserId status'
        );
        if (!order) return ack?.({ ok: false, message: 'Order not found' });

        const isAuthorized =
          role === 'admin' ||
          order.businessUserId?.toString() === userId ||
          order.assignedPartnerUserId?.toString() === userId;

        if (!isAuthorized) {
          return ack?.({ ok: false, code: 'FORBIDDEN', message: 'Forbidden for this order' });
        }

        if (TERMINAL_STATUSES.includes(order.status)) {
          return ack?.({
            ok: false,
            code: 'TRACKING_ENDED',
            message: 'Live tracking is closed for completed or cancelled orders',
          });
        }

        socket.join(`order:${orderId}`);
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false, message: 'Failed to join order room' });
      }
    });

    socket.on('leave_order_room', (orderId) => {
      if (orderId) socket.leave(`order:${orderId}`);
    });

    socket.on('partner:location_update', async (payload, ack) => {
      try {
        if (role !== 'partner') {
          return ack?.({
            ok: false,
            code: 'FORBIDDEN',
            message: 'Only delivery partners can emit location updates',
          });
        }

        // Throttle high-frequency GPS location events per partner
        const minInterval = Number(
          payload?._testMinIntervalMs ?? config.locationUpdateMinIntervalMs
        );
        const nowMs = Date.now();
        const prevMs = lastLocationEmitByUser.get(userId) || 0;
        if (minInterval > 0 && nowMs - prevMs < minInterval) {
          return ack?.({
            ok: false,
            code: 'RATE_LIMITED',
            message: 'Location updates are throttled. Please wait before sending again.',
          });
        }

        const lng = Number(payload?.longitude ?? payload?.lng);
        const lat = Number(payload?.latitude ?? payload?.lat);
        if (!isValidCoordinates(lng, lat)) {
          return ack?.({
            ok: false,
            code: 'INVALID_COORDS',
            message: 'Valid latitude and longitude are required',
          });
        }

        const partner = await Partner.findOne({ userId: socket.user._id });
        if (!partner || !partner.isOnline || partner.verificationStatus !== 'approved') {
          return ack?.({
            ok: false,
            code: 'PARTNER_INELIGIBLE',
            message: 'Partner must be verified and online to broadcast live location',
          });
        }

        // Live tracking broadcast operates strictly during an active delivery session
        if (!partner.currentOrderId) {
          return ack?.({
            ok: false,
            code: 'NO_ACTIVE_DELIVERY',
            message: 'Live GPS tracking is only permitted during an active delivery session',
          });
        }

        const activeOrder = await Order.findOne({
          _id: partner.currentOrderId,
          assignedPartnerId: partner._id,
          status: { $in: TRACKABLE_DELIVERY_STATUSES },
        });

        if (!activeOrder) {
          return ack?.({
            ok: false,
            code: 'NO_ACTIVE_DELIVERY',
            message: 'Active trackable delivery not found',
          });
        }

        lastLocationEmitByUser.set(userId, nowMs);

        const coordinates = [lng, lat];
        const now = new Date(nowMs);
        partner.lastKnownLocation = { type: 'Point', coordinates };
        partner.locationUpdatedAt = now;
        await partner.save();

        await PartnerLocation.create({
          partnerId: partner._id,
          orderId: activeOrder._id,
          location: { type: 'Point', coordinates },
          heading: Number(payload?.heading || 0),
          speedKmh: Number(payload?.speedKmh || 0),
          accuracyMeters: Number(payload?.accuracyMeters || 10),
          isActiveDelivery: true,
          recordedAt: now,
        });

        const targetCoords =
          activeOrder.status === ORDER_STATUS.ASSIGNED
            ? activeOrder.pickup.location.coordinates
            : activeOrder.drop.location.coordinates;
        const remainingKm = calculateDistanceKm(coordinates, targetCoords);
        const etaMinutes = estimateDeliveryMinutes(remainingKm, activeOrder.priority);

        const updatePayload = {
          orderId: activeOrder._id.toString(),
          orderCode: activeOrder.orderCode,
          partnerId: partner._id.toString(),
          coordinates,
          latitude: lat,
          longitude: lng,
          remainingKm,
          etaMinutes,
          status: activeOrder.status,
          recordedAt: now.toISOString(),
        };

        // Scope broadcast strictly to authorized rooms (active order room, owning business, admins)
        ioInstance.to(`order:${activeOrder._id}`).emit('partner_location_updated', updatePayload);
        ioInstance
          .to(`user:${activeOrder.businessUserId}`)
          .emit('partner_location_updated', updatePayload);
        ioInstance.to('role:admin').emit('partner_location_updated', updatePayload);

        ack?.({ ok: true, recordedAt: now.toISOString(), remainingKm, etaMinutes });
      } catch {
        ack?.({ ok: false, message: 'Unable to process location update' });
      }
    });
  });

  return ioInstance;
}

function getIO() {
  return ioInstance;
}

function emitToUser(userId, event, data) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${userId.toString()}`).emit(event, data);
}

function emitToOrder(orderId, event, data) {
  if (!ioInstance || !orderId) return;
  ioInstance.to(`order:${orderId.toString()}`).emit(event, data);
}

function emitToRole(role, event, data) {
  if (!ioInstance || !role) return;
  ioInstance.to(`role:${role}`).emit(event, data);
}

module.exports = {
  initSocketServer,
  getIO,
  emitToUser,
  emitToOrder,
  emitToRole,
  resetLocationThrottle,
};
