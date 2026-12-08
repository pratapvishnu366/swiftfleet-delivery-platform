const fs = require('fs');
const path = require('path');
const {
  User,
  Partner,
  Order,
  Earnings,
  PartnerLocation,
  Review,
} = require('../models');
const {
  uploadVerificationDocument,
  PRIVATE_UPLOAD_DIR,
} = require('../config/cloudinary');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { isAdult } = require('../utils/age');
const {
  isValidCoordinates,
  calculateDistanceKm,
  estimateDeliveryMinutes,
} = require('../utils/geo');
const { ACTIVE_ORDER_STATUSES, ORDER_STATUS } = require('../utils/orderLifecycle');
const { emitToOrder, emitToUser, emitToRole } = require('../sockets/socketManager');

async function getPartnerOrFail(userId) {
  const partner = await Partner.findOne({ userId }).populate(
    'currentOrderId',
    'orderCode status pickup drop recipient deliveryFee partnerPayout distanceKm estimatedMinutes priority'
  );
  if (!partner) {
    throw new AppError('Partner profile not found.', 404, 'PARTNER_NOT_FOUND');
  }
  return partner;
}

const getPartnerProfile = asyncHandler(async (req, res) => {
  const partner = await getPartnerOrFail(req.user._id);

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [todayAgg, weekAgg, totalAgg, activeDeliveries, pendingRequests, completedCount, recentDeliveries] =
    await Promise.all([
      Earnings.aggregate([
        { $match: { partnerId: partner._id, earnedAt: { $gte: startOfToday } } },
        { $group: { _id: null, total: { $sum: '$netEarning' }, count: { $sum: 1 } } },
      ]),
      Earnings.aggregate([
        { $match: { partnerId: partner._id, earnedAt: { $gte: startOfWeek } } },
        { $group: { _id: null, total: { $sum: '$netEarning' }, count: { $sum: 1 } } },
      ]),
      Earnings.aggregate([
        { $match: { partnerId: partner._id } },
        { $group: { _id: null, total: { $sum: '$netEarning' }, count: { $sum: 1 } } },
      ]),
      Order.countDocuments({
        assignedPartnerId: partner._id,
        status: { $in: [ORDER_STATUS.ASSIGNED, ORDER_STATUS.PICKED_UP, ORDER_STATUS.IN_TRANSIT] },
      }),
      partner.verificationStatus === 'approved' && !partner.currentOrderId
        ? Order.countDocuments({
            status: ORDER_STATUS.SEARCHING_FOR_PARTNER,
            assignedPartnerId: null,
            'matching.rejectedPartnerIds': { $ne: partner._id },
          })
        : Promise.resolve(0),
      Order.countDocuments({
        assignedPartnerId: partner._id,
        status: ORDER_STATUS.DELIVERED,
      }),
      Order.find({ assignedPartnerId: partner._id })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('businessId', 'companyName'),
    ]);

  const adultEligible = isAdult(partner.dateOfBirth, 18);

  res.status(200).json({
    success: true,
    user: req.user.toSafeJSON(),
    partner,
    recentDeliveries,
    eligibility: {
      isAdult: adultEligible,
      isApproved: partner.verificationStatus === 'approved',
      isAccountActive: req.user.status === 'active',
      hasLocation: Boolean(partner.lastKnownLocation?.coordinates?.length === 2),
      canGoOnline:
        adultEligible &&
        partner.verificationStatus === 'approved' &&
        req.user.status === 'active',
    },
    stats: {
      totalEarnings: totalAgg[0]?.total || 0,
      todayEarnings: todayAgg[0]?.total || 0,
      todayCompletedDeliveries: todayAgg[0]?.count || 0,
      weeklyEarnings: weekAgg[0]?.total || 0,
      completedDeliveries: completedCount,
      activeDeliveries,
      pendingRequests,
      averageRating: partner.ratingAverage || 0,
      ratingCount: partner.ratingCount || 0,
      isOnline: partner.isOnline,
      isAvailable: partner.isAvailable,
    },
  });
});

const updatePartnerProfile = asyncHandler(async (req, res) => {
  const partner = await getPartnerOrFail(req.user._id);
  const {
    name,
    phone,
    address,
    city,
    dateOfBirth,
    vehicleType,
    vehicleNumber,
    licenseNumber,
    idProofType,
    idProofNumber,
  } = req.body;

  if (name || phone) {
    const userUpdates = {};
    if (name) userUpdates.name = name.trim();
    if (phone) userUpdates.phone = phone.trim();
    await User.findByIdAndUpdate(req.user._id, { $set: userUpdates });
  }

  if (dateOfBirth !== undefined) {
    if (!isAdult(dateOfBirth, 18)) {
      throw new AppError('Delivery partners must be at least 18 years old.', 400, 'UNDERAGE_PARTNER');
    }
    partner.dateOfBirth = new Date(dateOfBirth);
  }
  if (address !== undefined) partner.address = address.trim();
  if (city !== undefined) partner.city = city.trim();
  if (vehicleType !== undefined) partner.vehicleType = vehicleType;
  if (vehicleNumber !== undefined) partner.vehicleNumber = vehicleNumber.trim().toUpperCase();
  if (licenseNumber !== undefined) partner.licenseNumber = licenseNumber.trim().toUpperCase();
  if (idProofType !== undefined) partner.idProofType = idProofType;
  if (idProofNumber !== undefined) partner.idProofNumber = idProofNumber.trim();

  await partner.save();
  const updatedUser = await User.findById(req.user._id);

  res.status(200).json({
    success: true,
    message: 'Partner profile updated successfully.',
    user: updatedUser.toSafeJSON(),
    partner,
  });
});

const toggleAvailability = asyncHandler(async (req, res) => {
  const partner = await getPartnerOrFail(req.user._id);
  const { isOnline, longitude, latitude } = req.body;

  if (typeof isOnline !== 'boolean') {
    throw new AppError('isOnline boolean flag is required.', 400, 'INVALID_AVAILABILITY');
  }

  if (isOnline) {
    if (partner.verificationStatus !== 'approved') {
      throw new AppError(
        'Only verified and approved partners can go online.',
        403,
        'PARTNER_NOT_VERIFIED'
      );
    }
    if (!isAdult(partner.dateOfBirth, 18)) {
      throw new AppError(
        'Partner does not meet adult age eligibility (18+).',
        403,
        'UNDERAGE_PARTNER'
      );
    }

    if (longitude !== undefined && latitude !== undefined) {
      const lng = Number(longitude);
      const lat = Number(latitude);
      if (!isValidCoordinates(lng, lat)) {
        throw new AppError('Valid GPS coordinates are required to go online.', 400, 'INVALID_COORDS');
      }
      partner.lastKnownLocation = { type: 'Point', coordinates: [lng, lat] };
      partner.locationUpdatedAt = new Date();
    }

    if (!partner.lastKnownLocation?.coordinates?.length) {
      throw new AppError(
        'Please enable location access or set your current location before going online.',
        400,
        'LOCATION_REQUIRED'
      );
    }

    partner.isOnline = true;
    partner.isAvailable = !partner.currentOrderId;
  } else {
    if (partner.currentOrderId) {
      throw new AppError(
        'Cannot go offline while you have an active delivery assigned.',
        409,
        'ACTIVE_DELIVERY_IN_PROGRESS'
      );
    }
    partner.isOnline = false;
    partner.isAvailable = false;
  }

  await partner.save();

  res.status(200).json({
    success: true,
    message: partner.isOnline
      ? 'You are now online and ready to receive delivery offers.'
      : 'You are now offline.',
    partner,
  });
});

const submitVerification = asyncHandler(async (req, res) => {
  const partner = await getPartnerOrFail(req.user._id);
  const {
    idProofType,
    idProofNumber,
    licenseNumber,
    vehicleType,
    vehicleNumber,
    docType,
  } = req.body;

  if (idProofType) partner.idProofType = idProofType;
  if (idProofNumber) partner.idProofNumber = idProofNumber.trim();
  if (licenseNumber) partner.licenseNumber = licenseNumber.trim().toUpperCase();
  if (vehicleType) partner.vehicleType = vehicleType;
  if (vehicleNumber) partner.vehicleNumber = vehicleNumber.trim().toUpperCase();

  const files = req.files || (req.file ? [req.file] : []);
  if (!files.length && !partner.documents.length) {
    throw new AppError(
      'Please upload at least one valid identity or license document (JPEG, PNG, WEBP, or PDF).',
      400,
      'DOCUMENT_REQUIRED'
    );
  }

  const allowedDocTypes = ['government_id', 'driving_license', 'vehicle_rc', 'profile_photo'];
  const requestedDocTypes = Array.isArray(docType) ? docType : [docType];

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const resolvedDocType = allowedDocTypes.includes(requestedDocTypes[i])
      ? requestedDocTypes[i]
      : i === 0
      ? 'government_id'
      : 'driving_license';

    const uploaded = await uploadVerificationDocument(file, partner._id.toString());
    partner.documents.push({
      docType: resolvedDocType,
      ...uploaded,
      uploadedAt: new Date(),
    });
  }

  partner.verificationStatus = 'under_review';
  partner.verificationRejectionReason = '';
  await partner.save();

  emitToRole('admin', 'verification_updated', {
    partnerId: partner._id.toString(),
    partnerName: req.user.name,
    verificationStatus: 'under_review',
  });

  res.status(200).json({
    success: true,
    message: 'Verification documents submitted for administrator review.',
    partner,
  });
});

const getPrivateDocument = asyncHandler(async (req, res) => {
  const filename = path.basename(req.params.filename);
  const partner = await Partner.findOne({ 'documents.publicId': filename });
  if (!partner) {
    throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
  }

  const isOwner = partner.userId.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';
  if (!isOwner && !isAdmin) {
    throw new AppError('Forbidden: cannot access another partner’s verification documents.', 403, 'FORBIDDEN');
  }

  const fullPath = path.join(PRIVATE_UPLOAD_DIR, filename);
  if (!fs.existsSync(fullPath)) {
    throw new AppError('Document file is unavailable on storage.', 404, 'FILE_MISSING');
  }

  res.sendFile(fullPath);
});

const updateLocation = asyncHandler(async (req, res) => {
  const partner = await getPartnerOrFail(req.user._id);
  const lng = Number(req.body.longitude ?? req.body.lng);
  const lat = Number(req.body.latitude ?? req.body.lat);

  if (!isValidCoordinates(lng, lat)) {
    throw new AppError('Valid latitude and longitude coordinates are required.', 400, 'INVALID_COORDS');
  }

  const coordinates = [lng, lat];
  const now = new Date();
  partner.lastKnownLocation = { type: 'Point', coordinates };
  partner.locationUpdatedAt = now;
  await partner.save();

  let activeOrder = null;
  if (partner.currentOrderId) {
    activeOrder = await Order.findOne({
      _id: partner.currentOrderId._id || partner.currentOrderId,
      status: { $in: ACTIVE_ORDER_STATUSES },
    });
  }

  await PartnerLocation.create({
    partnerId: partner._id,
    orderId: activeOrder?._id || null,
    location: { type: 'Point', coordinates },
    heading: Number(req.body.heading || 0),
    speedKmh: Number(req.body.speedKmh || 0),
    accuracyMeters: Number(req.body.accuracyMeters || 10),
    isActiveDelivery: Boolean(activeOrder),
    recordedAt: now,
  });

  let trackingInfo = null;
  if (activeOrder) {
    const targetCoords =
      activeOrder.status === ORDER_STATUS.ASSIGNED
        ? activeOrder.pickup.location.coordinates
        : activeOrder.drop.location.coordinates;
    const remainingKm = calculateDistanceKm(coordinates, targetCoords);
    const etaMinutes = estimateDeliveryMinutes(remainingKm, activeOrder.priority);

    trackingInfo = {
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

    emitToOrder(activeOrder._id, 'partner_location_updated', trackingInfo);
    emitToUser(activeOrder.businessUserId, 'partner_location_updated', trackingInfo);
    emitToRole('admin', 'partner_location_updated', trackingInfo);
  }

  res.status(200).json({
    success: true,
    message: 'Location updated.',
    location: partner.lastKnownLocation,
    locationUpdatedAt: now,
    trackingInfo,
  });
});

const getPerformanceReport = asyncHandler(async (req, res) => {
  const partner = await getPartnerOrFail(req.user._id);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [dailyStats, recentReviews, statusCounts] = await Promise.all([
    Earnings.aggregate([
      { $match: { partnerId: partner._id, earnedAt: { $gte: thirtyDaysAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$earnedAt' } },
          deliveries: { $sum: 1 },
          earnings: { $sum: '$netEarning' },
          distanceKm: { $sum: '$distanceKm' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Review.find({ partnerId: partner._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('businessId', 'companyName')
      .populate('orderId', 'orderCode'),
    Order.aggregate([
      { $match: { assignedPartnerId: partner._id } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const countsMap = statusCounts.reduce((acc, item) => {
    acc[item._id] = item.count;
    return acc;
  }, {});

  const delivered = countsMap[ORDER_STATUS.DELIVERED] || 0;
  const cancelled = countsMap[ORDER_STATUS.CANCELLED] || 0;
  const totalAssigned = Object.values(countsMap).reduce((a, b) => a + b, 0);
  const completionRate =
    delivered + cancelled > 0
      ? Number(((delivered / (delivered + cancelled)) * 100).toFixed(1))
      : delivered > 0
      ? 100
      : 0;

  res.status(200).json({
    success: true,
    summary: {
      totalAssigned,
      delivered,
      cancelled,
      completionRate,
      ratingAverage: partner.ratingAverage || 0,
      ratingCount: partner.ratingCount || 0,
    },
    dailyStats: dailyStats.map((d) => ({
      date: d._id,
      deliveries: d.deliveries,
      earnings: d.earnings,
      distanceKm: Number(d.distanceKm.toFixed(1)),
    })),
    recentReviews,
  });
});

module.exports = {
  getPartnerProfile,
  updatePartnerProfile,
  toggleAvailability,
  submitVerification,
  getPrivateDocument,
  updateLocation,
  getPerformanceReport,
};
