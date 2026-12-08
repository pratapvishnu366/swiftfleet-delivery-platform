const crypto = require('crypto');
const { Business, User, Order, Partner } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const {
  isValidCoordinates,
  calculateDistanceKm,
  estimateDeliveryMinutes,
  calculateDeliveryPricing,
} = require('../utils/geo');
const { ORDER_STATUS, ACTIVE_ORDER_STATUSES } = require('../utils/orderLifecycle');
const { isAdult } = require('../utils/age');
const { recordOrderEvent } = require('../services/orderEventService');
const {
  findNearbyEligiblePartners,
  initiateMatching,
} = require('../services/matchingService');
const { createNotification } = require('../services/notificationService');
const { emitToRole } = require('../sockets/socketManager');
const config = require('../config/env');

async function getBusinessOrFail(userId) {
  const business = await Business.findOne({ userId });
  if (!business) {
    throw new AppError('Business profile not found.', 404, 'BUSINESS_NOT_FOUND');
  }
  return business;
}

function generateOrderCode() {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ORD-${year}-${suffix}`;
}

const getBusinessDashboard = asyncHandler(async (req, res) => {
  const business = await getBusinessOrFail(req.user._id);

  const [statusBreakdown, avgDeliveryAgg, recentOrders, dailyTrend] = await Promise.all([
    Order.aggregate([
      { $match: { businessId: business._id } },
      { $group: { _id: '$status', count: { $sum: 1 }, totalFee: { $sum: '$deliveryFee' } } },
    ]),
    Order.aggregate([
      {
        $match: {
          businessId: business._id,
          status: ORDER_STATUS.DELIVERED,
          'timestampsLog.deliveredAt': { $ne: null },
        },
      },
      {
        $project: {
          durationMinutes: {
            $divide: [{ $subtract: ['$timestampsLog.deliveredAt', '$createdAt'] }, 60000],
          },
        },
      },
      {
        $group: {
          _id: null,
          avgMinutes: { $avg: '$durationMinutes' },
        },
      },
    ]),
    Order.find({ businessId: business._id })
      .sort({ createdAt: -1 })
      .limit(8)
      .populate({
        path: 'assignedPartnerId',
        select: 'vehicleType vehicleNumber ratingAverage lastKnownLocation userId',
        populate: { path: 'userId', select: 'name phone' },
      }),
    Order.aggregate([
      {
        $match: {
          businessId: business._id,
          createdAt: { $gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          orders: { $sum: 1 },
          delivered: {
            $sum: { $cond: [{ $eq: ['$status', ORDER_STATUS.DELIVERED] }, 1, 0] },
          },
          spend: { $sum: '$deliveryFee' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const counts = statusBreakdown.reduce((acc, row) => {
    acc[row._id] = row.count;
    return acc;
  }, {});

  const totalOrders = Object.values(counts).reduce((sum, val) => sum + val, 0);
  const activeOrders =
    (counts[ORDER_STATUS.ASSIGNED] || 0) +
    (counts[ORDER_STATUS.PICKED_UP] || 0) +
    (counts[ORDER_STATUS.IN_TRANSIT] || 0);
  const pendingAssignments =
    (counts[ORDER_STATUS.CREATED] || 0) + (counts[ORDER_STATUS.SEARCHING_FOR_PARTNER] || 0);
  const completedOrders = counts[ORDER_STATUS.DELIVERED] || 0;
  const cancelledOrders = counts[ORDER_STATUS.CANCELLED] || 0;
  const totalSpend = statusBreakdown.reduce((sum, row) => sum + (row.totalFee || 0), 0);

  res.status(200).json({
    success: true,
    user: req.user.toSafeJSON(),
    business,
    stats: {
      totalOrders,
      activeOrders,
      completedOrders,
      pendingAssignments,
      cancelledOrders,
      averageDeliveryMinutes: Math.round(avgDeliveryAgg[0]?.avgMinutes || 0),
      totalSpend,
    },
    recentOrders,
    dailyTrend: dailyTrend.map((d) => ({
      date: d._id,
      orders: d.orders,
      delivered: d.delivered,
      spend: d.spend,
    })),
  });
});

const getBusinessProfile = asyncHandler(async (req, res) => {
  const business = await getBusinessOrFail(req.user._id);
  res.status(200).json({
    success: true,
    user: req.user.toSafeJSON(),
    business,
  });
});

const updateBusinessProfile = asyncHandler(async (req, res) => {
  const business = await getBusinessOrFail(req.user._id);
  const {
    companyName,
    contactPerson,
    phone,
    businessCategory,
    gstNumber,
    address,
    city,
    defaultPickupLocation,
  } = req.body;

  if (contactPerson || phone) {
    const userUpdates = {};
    if (contactPerson) userUpdates.name = contactPerson.trim();
    if (phone) userUpdates.phone = phone.trim();
    await User.findByIdAndUpdate(req.user._id, { $set: userUpdates });
  }

  if (companyName) business.companyName = companyName.trim();
  if (contactPerson) business.contactPerson = contactPerson.trim();
  if (businessCategory) business.businessCategory = businessCategory;
  if (gstNumber !== undefined) business.gstNumber = gstNumber.trim().toUpperCase();
  if (address) business.address = address.trim();
  if (city) business.city = city.trim();
  if (
    defaultPickupLocation?.coordinates &&
    isValidCoordinates(
      Number(defaultPickupLocation.coordinates[0]),
      Number(defaultPickupLocation.coordinates[1])
    )
  ) {
    business.defaultPickupLocation = {
      type: 'Point',
      coordinates: defaultPickupLocation.coordinates.map(Number),
    };
  }

  await business.save();
  const updatedUser = await User.findById(req.user._id);

  res.status(200).json({
    success: true,
    message: 'Business profile updated successfully.',
    user: updatedUser.toSafeJSON(),
    business,
  });
});

const getBusinessOrders = asyncHandler(async (req, res) => {
  const business = await getBusinessOrFail(req.user._id);
  const { status, search, page = 1, limit = 15 } = req.query;

  const filter = { businessId: business._id };
  if (status && status !== 'ALL') {
    if (status === 'ACTIVE') {
      filter.status = { $in: ACTIVE_ORDER_STATUSES };
    } else {
      filter.status = status;
    }
  }
  if (search && search.trim()) {
    const regex = new RegExp(search.trim(), 'i');
    filter.$or = [
      { orderCode: regex },
      { 'recipient.name': regex },
      { 'pickup.address': regex },
      { 'drop.address': regex },
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 15));

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate({
        path: 'assignedPartnerId',
        select: 'vehicleType vehicleNumber ratingAverage lastKnownLocation userId',
        populate: { path: 'userId', select: 'name phone' },
      }),
    Order.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    orders,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  });
});

const getNearbyEligiblePartners = asyncHandler(async (req, res) => {
  const lng = Number(req.query.lng ?? req.query.longitude);
  const lat = Number(req.query.lat ?? req.query.latitude);
  const radiusKm = Math.min(50, Math.max(1, Number(req.query.radiusKm || config.matching.searchRadiusKm)));

  if (!isValidCoordinates(lng, lat)) {
    throw new AppError('Valid pickup latitude and longitude are required.', 400, 'INVALID_COORDS');
  }

  const partners = await findNearbyEligiblePartners({
    coordinates: [lng, lat],
    radiusKm,
    limit: 15,
  });

  res.status(200).json({
    success: true,
    radiusKm,
    partners,
  });
});

const createBusinessOrder = asyncHandler(async (req, res) => {
  const business = await getBusinessOrFail(req.user._id);
  const {
    pickup,
    drop,
    recipient,
    packageDetails,
    deliveryInstructions = '',
    priority = 'standard',
    matchingMode = 'auto',
    preferredPartnerId = null,
    searchRadiusKm,
  } = req.body;

  const pickupLng = Number(pickup?.coordinates?.[0] ?? pickup?.longitude ?? pickup?.lng);
  const pickupLat = Number(pickup?.coordinates?.[1] ?? pickup?.latitude ?? pickup?.lat);
  const dropLng = Number(drop?.coordinates?.[0] ?? drop?.longitude ?? drop?.lng);
  const dropLat = Number(drop?.coordinates?.[1] ?? drop?.latitude ?? drop?.lat);

  if (!isValidCoordinates(pickupLng, pickupLat)) {
    throw new AppError('Valid pickup coordinates are required.', 400, 'INVALID_PICKUP_COORDS');
  }
  if (!isValidCoordinates(dropLng, dropLat)) {
    throw new AppError('Valid drop coordinates are required.', 400, 'INVALID_DROP_COORDS');
  }

  const pickupCoords = [pickupLng, pickupLat];
  const dropCoords = [dropLng, dropLat];
  const distanceKm = Math.max(0.5, calculateDistanceKm(pickupCoords, dropCoords));
  const estimatedMinutes = estimateDeliveryMinutes(distanceKm, priority);
  const weightKg = Number(packageDetails?.weightKg || 1);
  const pricing = calculateDeliveryPricing(distanceKm, priority, weightKg);

  const orderCode = generateOrderCode();

  // Validate manual preferred partner if requested
  let manualPartner = null;
  if (matchingMode === 'manual' && preferredPartnerId) {
    manualPartner = await Partner.findById(preferredPartnerId).populate('userId', 'name phone status');
    if (
      !manualPartner ||
      manualPartner.verificationStatus !== 'approved' ||
      !manualPartner.isOnline ||
      !manualPartner.isAvailable ||
      manualPartner.currentOrderId ||
      manualPartner.userId?.status !== 'active' ||
      !isAdult(manualPartner.dateOfBirth, 18)
    ) {
      throw new AppError(
        'Selected partner is not currently eligible or available for assignment.',
        409,
        'PARTNER_UNAVAILABLE'
      );
    }
  }

  const order = await Order.create({
    orderCode,
    businessId: business._id,
    businessUserId: req.user._id,
    pickup: {
      address: pickup.address.trim(),
      landmark: pickup.landmark?.trim() || '',
      contactName: pickup.contactName?.trim() || business.contactPerson,
      contactPhone: pickup.contactPhone?.trim() || req.user.phone,
      location: { type: 'Point', coordinates: pickupCoords },
    },
    drop: {
      address: drop.address.trim(),
      landmark: drop.landmark?.trim() || '',
      location: { type: 'Point', coordinates: dropCoords },
    },
    recipient: {
      name: recipient.name.trim(),
      phone: recipient.phone.trim(),
      email: recipient.email?.trim() || '',
    },
    packageDetails: {
      description: packageDetails.description.trim(),
      category: packageDetails.category || 'parcel',
      weightKg,
      fragile: Boolean(packageDetails.fragile),
      declaredValue: Number(packageDetails.declaredValue || 0),
    },
    deliveryInstructions: deliveryInstructions.trim(),
    priority,
    distanceKm,
    estimatedMinutes,
    deliveryFee: pricing.deliveryFee,
    platformCommission: pricing.platformCommission,
    partnerPayout: pricing.partnerPayout,
    status: ORDER_STATUS.CREATED,
    matching: {
      mode: manualPartner ? 'manual' : 'auto',
      searchRadiusKm: Number(searchRadiusKm || config.matching.searchRadiusKm),
      maxAttempts: config.matching.maxAttempts,
    },
  });

  await Business.findByIdAndUpdate(business._id, { $inc: { totalOrders: 1 } });

  await recordOrderEvent({
    orderId: order._id,
    orderCode: order.orderCode,
    eventType: 'ORDER_CREATED',
    fromStatus: null,
    toStatus: ORDER_STATUS.CREATED,
    actorUserId: req.user._id,
    actorRole: 'business',
    note: `Order created by ${business.companyName} (${distanceKm} km, ₹${pricing.deliveryFee}).`,
  });

  let matchingResult = null;
  if (manualPartner) {
    // Send direct targeted offer to the manually selected eligible partner
    const distToPickup = manualPartner.lastKnownLocation?.coordinates?.length
      ? calculateDistanceKm(manualPartner.lastKnownLocation.coordinates, pickupCoords)
      : 0;
    const expiresAt = new Date(Date.now() + config.matching.offerTimeoutSec * 1000);

    order.status = ORDER_STATUS.SEARCHING_FOR_PARTNER;
    order.matching.currentOfferPartnerId = manualPartner._id;
    order.matching.offerSentAt = new Date();
    order.matching.offerExpiresAt = expiresAt;
    order.matching.attempts = 1;
    order.matching.attemptedPartnerIds = [manualPartner._id];
    order.matching.partnerDistanceToPickupKm = distToPickup;
    await order.save();

    await recordOrderEvent({
      orderId: order._id,
      orderCode: order.orderCode,
      eventType: 'MANUAL_PARTNER_OFFER_SENT',
      fromStatus: ORDER_STATUS.CREATED,
      toStatus: ORDER_STATUS.SEARCHING_FOR_PARTNER,
      actorUserId: req.user._id,
      actorRole: 'business',
      note: `Direct delivery offer sent to ${manualPartner.userId.name} (${distToPickup} km away).`,
    });

    await createNotification({
      userId: manualPartner.userId._id,
      role: 'partner',
      type: 'new_delivery_request',
      title: `Direct Delivery Request: ${order.orderCode}`,
      message: `${business.companyName} requested you • Earn ₹${order.partnerPayout} (${distanceKm} km)`,
      orderId: order._id,
      metadata: {
        orderCode: order.orderCode,
        distanceToPickupKm: distToPickup,
        partnerPayout: order.partnerPayout,
        expiresAt: expiresAt.toISOString(),
      },
      socketEvent: 'new_delivery_request',
      socketPayload: {
        order: order.toObject(),
        distanceToPickupKm: distToPickup,
        expiresAt: expiresAt.toISOString(),
      },
    });

    matchingResult = {
      offeredPartner: {
        _id: manualPartner._id,
        partnerName: manualPartner.userId.name,
        distanceKm: distToPickup,
      },
    };
  } else {
    matchingResult = await initiateMatching(order._id);
  }

  const latestOrder = await Order.findById(order._id).populate(
    'matching.currentOfferPartnerId',
    'vehicleType vehicleNumber ratingAverage'
  );

  emitToRole('admin', 'order_status_updated', {
    orderId: latestOrder._id.toString(),
    orderCode: latestOrder.orderCode,
    status: latestOrder.status,
  });

  res.status(201).json({
    success: true,
    message: matchingResult?.offeredPartner
      ? `Order ${latestOrder.orderCode} created and offered to nearby partner ${matchingResult.offeredPartner.partnerName}.`
      : `Order ${latestOrder.orderCode} created and is searching for nearby available partners.`,
    order: latestOrder,
    offeredPartner: matchingResult?.offeredPartner || null,
  });
});

module.exports = {
  getBusinessDashboard,
  getBusinessProfile,
  updateBusinessProfile,
  getBusinessOrders,
  getNearbyEligiblePartners,
  createBusinessOrder,
};
