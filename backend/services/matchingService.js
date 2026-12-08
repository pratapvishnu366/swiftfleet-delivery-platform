const mongoose = require('mongoose');
const config = require('../config/env');
const { Partner, Order } = require('../models');
const { ORDER_STATUS } = require('../utils/orderLifecycle');
const { isAdult } = require('../utils/age');
const { createNotification } = require('./notificationService');
const { recordOrderEvent } = require('./orderEventService');
const { emitToOrder, emitToUser } = require('../sockets/socketManager');

const activeOfferTimers = new Map();

function clearOfferTimer(orderId) {
  const key = orderId?.toString();
  if (!key) return;
  const timer = activeOfferTimers.get(key);
  if (timer) {
    clearTimeout(timer);
    activeOfferTimers.delete(key);
  }
}

function clearAllOfferTimers() {
  for (const timer of activeOfferTimers.values()) {
    clearTimeout(timer);
  }
  activeOfferTimers.clear();
}

/**
 * Uses MongoDB 2dsphere geospatial $geoNear aggregation to find verified,
 * online, available, adult partners within radiusKm, ranked by real proximity.
 */
async function findNearbyEligiblePartners({
  coordinates,
  radiusKm = config.matching.searchRadiusKm,
  excludePartnerIds = [],
  limit = 10,
}) {
  const excludedObjectIds = excludePartnerIds
    .filter(Boolean)
    .map((id) => new mongoose.Types.ObjectId(id.toString()));

  const candidates = await Partner.aggregate([
    {
      $geoNear: {
        near: {
          type: 'Point',
          coordinates,
        },
        distanceField: 'distanceMeters',
        maxDistance: radiusKm * 1000,
        spherical: true,
        query: {
          verificationStatus: 'approved',
          isOnline: true,
          isAvailable: true,
          currentOrderId: null,
          _id: { $nin: excludedObjectIds },
        },
      },
    },
    {
      $lookup: {
        from: 'users',
        localField: 'userId',
        foreignField: '_id',
        as: 'user',
      },
    },
    { $unwind: '$user' },
    {
      $match: {
        'user.status': 'active',
        'user.role': 'partner',
      },
    },
    {
      $sort: {
        distanceMeters: 1,
        ratingAverage: -1,
      },
    },
    { $limit: limit },
    {
      $project: {
        _id: 1,
        userId: 1,
        vehicleType: 1,
        vehicleNumber: 1,
        dateOfBirth: 1,
        ratingAverage: 1,
        completedDeliveries: 1,
        lastKnownLocation: 1,
        distanceKm: { $round: [{ $divide: ['$distanceMeters', 1000] }, 2] },
        partnerName: '$user.name',
        partnerPhone: '$user.phone',
        partnerEmail: '$user.email',
      },
    },
  ]);

  return candidates.filter((p) => isAdult(p.dateOfBirth, 18));
}

async function handleOfferExpiry(orderId, expectedPartnerId, candidateName = 'Partner', timeoutSec = config.matching.offerTimeoutSec) {
  clearOfferTimer(orderId);
  const latest = await Order.findById(orderId);
  if (
    !latest ||
    latest.status !== ORDER_STATUS.SEARCHING_FOR_PARTNER ||
    latest.assignedPartnerId ||
    latest.matching.currentOfferPartnerId?.toString() !== expectedPartnerId.toString()
  ) {
    return null;
  }

  const expiredPartner = await Partner.findById(expectedPartnerId).select('userId');

  await Order.findByIdAndUpdate(latest._id, {
    $set: {
      'matching.currentOfferPartnerId': null,
      'matching.offerExpiresAt': null,
    },
  });

  await recordOrderEvent({
    orderId: latest._id,
    orderCode: latest.orderCode,
    eventType: 'PARTNER_OFFER_EXPIRED',
    fromStatus: latest.status,
    toStatus: latest.status,
    actorRole: 'system',
    note: `Offer to ${candidateName} expired after ${timeoutSec}s. Searching next nearest partner.`,
  });

  if (expiredPartner?.userId) {
    await createNotification({
      userId: expiredPartner.userId,
      role: 'partner',
      type: 'offer_expired',
      title: `Offer Expired: ${latest.orderCode}`,
      message: `The delivery offer for ${latest.orderCode} expired and was reassigned.`,
      orderId: latest._id,
    });
  }

  return offerToNextPartner(latest._id);
}

async function offerToNextPartner(orderId) {
  clearOfferTimer(orderId);

  const order = await Order.findById(orderId);
  if (!order) return null;

  if (order.status !== ORDER_STATUS.SEARCHING_FOR_PARTNER || order.assignedPartnerId) {
    return null;
  }

  const maxAttempts = order.matching.maxAttempts || config.matching.maxAttempts;
  if (order.matching.attempts >= maxAttempts) {
    order.matching.currentOfferPartnerId = null;
    order.matching.offerExpiresAt = null;
    await order.save();

    await recordOrderEvent({
      orderId: order._id,
      orderCode: order.orderCode,
      eventType: 'MATCHING_EXHAUSTED',
      fromStatus: order.status,
      toStatus: order.status,
      actorRole: 'system',
      note: `Reached maximum matching attempts (${maxAttempts}). Order remains open for manual rematch.`,
    });
    return null;
  }

  const excludeIds = [
    ...(order.matching.attemptedPartnerIds || []),
    ...(order.matching.rejectedPartnerIds || []),
  ];

  const radiusKm = order.matching.searchRadiusKm || config.matching.searchRadiusKm;
  const nearby = await findNearbyEligiblePartners({
    coordinates: order.pickup.location.coordinates,
    radiusKm,
    excludePartnerIds: excludeIds,
    limit: 5,
  });

  if (!nearby.length) {
    order.matching.currentOfferPartnerId = null;
    order.matching.offerExpiresAt = null;
    await order.save();

    await recordOrderEvent({
      orderId: order._id,
      orderCode: order.orderCode,
      eventType: 'NO_PARTNER_IN_RADIUS',
      fromStatus: order.status,
      toStatus: order.status,
      actorRole: 'system',
      note: `No available verified partners found within ${radiusKm} km right now.`,
    });
    return null;
  }

  const candidate = nearby[0];
  const timeoutSec = config.matching.offerTimeoutSec;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + Math.max(timeoutSec, 1) * 1000);

  const updatedOrder = await Order.findOneAndUpdate(
    {
      _id: order._id,
      status: ORDER_STATUS.SEARCHING_FOR_PARTNER,
      assignedPartnerId: null,
    },
    {
      $set: {
        'matching.currentOfferPartnerId': candidate._id,
        'matching.offerSentAt': now,
        'matching.offerExpiresAt': expiresAt,
        'matching.partnerDistanceToPickupKm': candidate.distanceKm,
      },
      $inc: { 'matching.attempts': 1 },
      $addToSet: { 'matching.attemptedPartnerIds': candidate._id },
    },
    { new: true }
  );

  if (!updatedOrder) return null;

  await recordOrderEvent({
    orderId: updatedOrder._id,
    orderCode: updatedOrder.orderCode,
    eventType: 'PARTNER_OFFER_SENT',
    fromStatus: updatedOrder.status,
    toStatus: updatedOrder.status,
    actorRole: 'system',
    note: `Offered delivery to ${candidate.partnerName} (${candidate.distanceKm} km from pickup).`,
    metadata: {
      partnerId: candidate._id,
      distanceKm: candidate.distanceKm,
      attempt: updatedOrder.matching.attempts,
      expiresAt,
    },
  });

  await createNotification({
    userId: candidate.userId,
    role: 'partner',
    type: 'new_delivery_request',
    title: `New Delivery Offer: ${updatedOrder.orderCode}`,
    message: `Pickup ${candidate.distanceKm} km away • Earn ₹${updatedOrder.partnerPayout} (${updatedOrder.distanceKm} km trip)`,
    orderId: updatedOrder._id,
    metadata: {
      orderCode: updatedOrder.orderCode,
      distanceToPickupKm: candidate.distanceKm,
      deliveryFee: updatedOrder.deliveryFee,
      partnerPayout: updatedOrder.partnerPayout,
      expiresAt: expiresAt.toISOString(),
    },
    socketEvent: 'new_delivery_request',
    socketPayload: {
      order: updatedOrder.toObject(),
      distanceToPickupKm: candidate.distanceKm,
      expiresAt: expiresAt.toISOString(),
    },
  });

  if (timeoutSec > 0) {
    const timer = setTimeout(async () => {
      try {
        await handleOfferExpiry(updatedOrder._id, candidate._id, candidate.partnerName, timeoutSec);
      } catch (err) {
        if (config.nodeEnv !== 'test') {
          console.error('[Matching] Offer expiry handler error:', err.message);
        }
      }
    }, timeoutSec * 1000);

    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    activeOfferTimers.set(updatedOrder._id.toString(), timer);
  }

  return { order: updatedOrder, offeredPartner: candidate };
}

async function initiateMatching(orderId) {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, status: ORDER_STATUS.CREATED },
    { $set: { status: ORDER_STATUS.SEARCHING_FOR_PARTNER } },
    { new: true }
  );

  if (!order) return null;

  await recordOrderEvent({
    orderId: order._id,
    orderCode: order.orderCode,
    eventType: 'STATUS_CHANGED',
    fromStatus: ORDER_STATUS.CREATED,
    toStatus: ORDER_STATUS.SEARCHING_FOR_PARTNER,
    actorRole: 'system',
    note: 'Searching for nearby eligible delivery partners.',
  });

  emitToOrder(order._id, 'order_status_updated', {
    orderId: order._id.toString(),
    orderCode: order.orderCode,
    status: ORDER_STATUS.SEARCHING_FOR_PARTNER,
  });
  emitToUser(order.businessUserId, 'order_status_updated', {
    orderId: order._id.toString(),
    orderCode: order.orderCode,
    status: ORDER_STATUS.SEARCHING_FOR_PARTNER,
  });

  return offerToNextPartner(order._id);
}

module.exports = {
  findNearbyEligiblePartners,
  initiateMatching,
  offerToNextPartner,
  handleOfferExpiry,
  clearOfferTimer,
  clearAllOfferTimers,
};
