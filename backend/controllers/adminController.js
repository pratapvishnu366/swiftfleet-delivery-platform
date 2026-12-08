const {
  User,
  Partner,
  Business,
  Order,
  Earnings,
  Transaction,
  Dispute,
  AuditLog,
} = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { ORDER_STATUS, ACTIVE_ORDER_STATUSES } = require('../utils/orderLifecycle');
const { calculateAge } = require('../utils/age');
const { createNotification } = require('../services/notificationService');

async function logAdminAction(req, { action, targetType, targetId = null, reason = '', metadata = {} }) {
  return AuditLog.create({
    adminUserId: req.user._id,
    action,
    targetType,
    targetId,
    reason,
    metadata,
    ipAddress: req.ip || req.headers['x-forwarded-for'] || '',
  });
}

const getAdminDashboard = asyncHandler(async (req, res) => {
  const [
    totalUsers,
    usersByRoleAgg,
    totalPartners,
    verifiedPartners,
    pendingVerification,
    onlinePartners,
    registeredBusinesses,
    orderStatusAgg,
    openDisputes,
    earningsAgg,
    transactionCount,
    recentOrders,
    recentAuditLogs,
  ] = await Promise.all([
    User.countDocuments(),
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    Partner.countDocuments(),
    Partner.countDocuments({ verificationStatus: 'approved' }),
    Partner.countDocuments({ verificationStatus: { $in: ['pending', 'under_review'] } }),
    Partner.countDocuments({ isOnline: true, verificationStatus: 'approved' }),
    Business.countDocuments(),
    Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Dispute.countDocuments({ status: { $in: ['open', 'investigating'] } }),
    Earnings.aggregate([
      {
        $group: {
          _id: null,
          totalGrossFees: { $sum: '$deliveryFee' },
          totalPartnerPayouts: { $sum: '$netEarning' },
          totalCommission: { $sum: '$platformCommission' },
        },
      },
    ]),
    Transaction.countDocuments(),
    Order.find()
      .sort({ createdAt: -1 })
      .limit(8)
      .populate('businessId', 'companyName')
      .populate({
        path: 'assignedPartnerId',
        select: 'vehicleType userId',
        populate: { path: 'userId', select: 'name' },
      }),
    AuditLog.find()
      .sort({ createdAt: -1 })
      .limit(8)
      .populate('adminUserId', 'name email'),
  ]);

  const usersByRole = { partner: 0, business: 0, admin: 0 };
  for (const row of usersByRoleAgg) {
    if (row._id in usersByRole) usersByRole[row._id] = row.count;
  }

  const counts = orderStatusAgg.reduce((acc, row) => {
    acc[row._id] = row.count;
    return acc;
  }, {});

  const totalOrders = Object.values(counts).reduce((a, b) => a + b, 0);
  const completedDeliveries = counts[ORDER_STATUS.DELIVERED] || 0;
  const cancelledOrders = counts[ORDER_STATUS.CANCELLED] || 0;
  const activeOrders = ACTIVE_ORDER_STATUSES.reduce((sum, s) => sum + (counts[s] || 0), 0);
  const finalized = completedDeliveries + cancelledOrders;
  const deliveryCompletionRate =
    finalized > 0 ? Number(((completedDeliveries / finalized) * 100).toFixed(1)) : 0;

  res.status(200).json({
    success: true,
    stats: {
      totalUsers,
      usersByRole,
      totalPartners,
      verifiedPartners,
      pendingVerification,
      onlinePartners,
      registeredBusinesses,
      totalOrders,
      activeOrders,
      completedDeliveries,
      cancelledOrders,
      deliveryCompletionRate,
      openDisputes,
      transactionCount,
      totalGrossFees: earningsAgg[0]?.totalGrossFees || 0,
      totalPartnerPayouts: earningsAgg[0]?.totalPartnerPayouts || 0,
      totalCommission: earningsAgg[0]?.totalCommission || 0,
    },
    recentOrders,
    recentAuditLogs,
  });
});

const getAdminUsers = asyncHandler(async (req, res) => {
  const { role, status, search, page = 1, limit = 20 } = req.query;
  const filter = {};
  if (role && role !== 'ALL') filter.role = role;
  if (status && status !== 'ALL') filter.status = status;
  if (search && search.trim()) {
    const regex = new RegExp(search.trim(), 'i');
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    User.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    users: users.map((u) => u.toSafeJSON()),
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  });
});

const updateUserStatus = asyncHandler(async (req, res) => {
  const { status, reason = '' } = req.body;
  if (!['active', 'suspended'].includes(status)) {
    throw new AppError('Status must be either active or suspended.', 400, 'INVALID_STATUS');
  }

  const targetUser = await User.findById(req.params.id);
  if (!targetUser) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }

  if (targetUser._id.toString() === req.user._id.toString()) {
    throw new AppError('Administrators cannot suspend their own account.', 400, 'SELF_SUSPEND_FORBIDDEN');
  }

  targetUser.status = status;
  if (status === 'suspended') {
    targetUser.tokenVersion = (targetUser.tokenVersion || 0) + 1;
  }
  await targetUser.save();

  if (targetUser.role === 'partner' && status === 'suspended') {
    await Partner.findOneAndUpdate(
      { userId: targetUser._id },
      { $set: { isOnline: false, isAvailable: false } }
    );
  }

  await logAdminAction(req, {
    action: status === 'suspended' ? 'SUSPEND_USER' : 'REACTIVATE_USER',
    targetType: 'user',
    targetId: targetUser._id,
    reason: reason.trim(),
    metadata: { email: targetUser.email, role: targetUser.role, status },
  });

  await createNotification({
    userId: targetUser._id,
    role: targetUser.role,
    type: 'account_status_updated',
    title: status === 'suspended' ? 'Account Suspended' : 'Account Reactivated',
    message:
      status === 'suspended'
        ? `Your account has been suspended${reason.trim() ? `: ${reason.trim()}` : '.'}`
        : 'Your account has been reactivated by an administrator. You may log in again.',
    metadata: { status, reason: reason.trim() },
  });

  res.status(200).json({
    success: true,
    message: `User account ${status === 'suspended' ? 'suspended' : 'reactivated'} successfully.`,
    user: targetUser.toSafeJSON(),
  });
});

const getAdminPartners = asyncHandler(async (req, res) => {
  const { verificationStatus, search, page = 1, limit = 20 } = req.query;
  const filter = {};
  if (verificationStatus && verificationStatus !== 'ALL') {
    filter.verificationStatus = verificationStatus;
  }

  if (search && search.trim()) {
    const regex = new RegExp(search.trim(), 'i');
    const matchingUsers = await User.find({
      role: 'partner',
      $or: [{ name: regex }, { email: regex }, { phone: regex }],
    }).select('_id');
    filter.$or = [
      { userId: { $in: matchingUsers.map((u) => u._id) } },
      { vehicleNumber: regex },
      { licenseNumber: regex },
      { city: regex },
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));

  const [partners, total] = await Promise.all([
    Partner.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate('userId', 'name email phone status createdAt')
      .populate('currentOrderId', 'orderCode status'),
    Partner.countDocuments(filter),
  ]);

  const formatted = partners.map((p) => ({
    ...p.toObject(),
    age: calculateAge(p.dateOfBirth),
  }));

  res.status(200).json({
    success: true,
    partners: formatted,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  });
});

const approvePartner = asyncHandler(async (req, res) => {
  const partner = await Partner.findById(req.params.id).populate('userId', 'name email status');
  if (!partner) {
    throw new AppError('Partner not found.', 404, 'PARTNER_NOT_FOUND');
  }

  const age = calculateAge(partner.dateOfBirth);
  if (age === null || age < 18) {
    throw new AppError(
      'Cannot approve partner who does not meet minimum age requirement (18+).',
      400,
      'UNDERAGE_PARTNER'
    );
  }

  partner.verificationStatus = 'approved';
  partner.verificationRejectionReason = '';
  partner.verifiedBy = req.user._id;
  partner.verifiedAt = new Date();
  await partner.save();

  await logAdminAction(req, {
    action: 'APPROVE_PARTNER',
    targetType: 'partner',
    targetId: partner._id,
    reason: req.body.note?.trim() || 'Identity & vehicle documents verified',
    metadata: { partnerEmail: partner.userId?.email },
  });

  await createNotification({
    userId: partner.userId._id,
    role: 'partner',
    type: 'verification_updated',
    title: 'Verification Approved!',
    message: 'Your partner account has been approved. You can now go online and accept deliveries.',
    metadata: { verificationStatus: 'approved' },
    socketEvent: 'verification_updated',
    socketPayload: { partnerId: partner._id.toString(), verificationStatus: 'approved' },
  });

  res.status(200).json({
    success: true,
    message: `Partner ${partner.userId?.name || ''} approved successfully.`,
    partner,
  });
});

const rejectPartner = asyncHandler(async (req, res) => {
  const reason = req.body.reason?.trim();
  if (!reason || reason.length < 5) {
    throw new AppError(
      'Please provide a clear rejection reason (at least 5 characters).',
      400,
      'REASON_REQUIRED'
    );
  }

  const partner = await Partner.findById(req.params.id).populate('userId', 'name email status');
  if (!partner) {
    throw new AppError('Partner not found.', 404, 'PARTNER_NOT_FOUND');
  }

  partner.verificationStatus = 'rejected';
  partner.verificationRejectionReason = reason;
  partner.verifiedBy = req.user._id;
  partner.verifiedAt = new Date();
  partner.isOnline = false;
  partner.isAvailable = false;
  await partner.save();

  await logAdminAction(req, {
    action: 'REJECT_PARTNER',
    targetType: 'partner',
    targetId: partner._id,
    reason,
    metadata: { partnerEmail: partner.userId?.email },
  });

  await createNotification({
    userId: partner.userId._id,
    role: 'partner',
    type: 'verification_updated',
    title: 'Verification Requires Updates',
    message: `Your verification was rejected: ${reason}. Please re-upload valid documents.`,
    metadata: { verificationStatus: 'rejected', reason },
    socketEvent: 'verification_updated',
    socketPayload: {
      partnerId: partner._id.toString(),
      verificationStatus: 'rejected',
      reason,
    },
  });

  res.status(200).json({
    success: true,
    message: 'Partner verification rejected.',
    partner,
  });
});

const getAdminBusinesses = asyncHandler(async (req, res) => {
  const { search, page = 1, limit = 20 } = req.query;
  const filter = {};
  if (search && search.trim()) {
    const regex = new RegExp(search.trim(), 'i');
    filter.$or = [{ companyName: regex }, { contactPerson: regex }, { city: regex }];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));

  const [businesses, total] = await Promise.all([
    Business.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate('userId', 'name email phone status createdAt'),
    Business.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    businesses,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  });
});

const getAdminOrders = asyncHandler(async (req, res) => {
  const { status, search, from, to, page = 1, limit = 20 } = req.query;
  const filter = {};
  if (status && status !== 'ALL') {
    if (status === 'ACTIVE') {
      filter.status = { $in: ACTIVE_ORDER_STATUSES };
    } else {
      filter.status = status;
    }
  }
  if (from || to) {
    filter.createdAt = {};
    if (from) {
      const fromDate = new Date(from);
      if (!Number.isNaN(fromDate.getTime())) filter.createdAt.$gte = fromDate;
    }
    if (to) {
      const toDate = new Date(to);
      if (!Number.isNaN(toDate.getTime())) {
        toDate.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = toDate;
      }
    }
    if (!Object.keys(filter.createdAt).length) delete filter.createdAt;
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
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate('businessId', 'companyName contactPerson')
      .populate({
        path: 'assignedPartnerId',
        select: 'vehicleType vehicleNumber ratingAverage userId',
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

const getAdminDisputes = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const filter = {};
  if (status && status !== 'ALL') filter.status = status;

  const disputes = await Dispute.find(filter)
    .sort({ createdAt: -1 })
    .limit(50)
    .populate('orderId', 'orderCode status deliveryFee')
    .populate('raisedByUserId', 'name email role')
    .populate('resolvedBy', 'name email');

  res.status(200).json({
    success: true,
    disputes,
  });
});

const resolveDispute = asyncHandler(async (req, res) => {
  const { status, resolutionNotes } = req.body;
  if (!['investigating', 'resolved', 'dismissed'].includes(status)) {
    throw new AppError('Invalid dispute status.', 400, 'INVALID_DISPUTE_STATUS');
  }

  const dispute = await Dispute.findById(req.params.id).populate('orderId', 'orderCode');
  if (!dispute) {
    throw new AppError('Dispute not found.', 404, 'DISPUTE_NOT_FOUND');
  }

  dispute.status = status;
  if (resolutionNotes !== undefined) dispute.resolutionNotes = resolutionNotes.trim();
  if (status === 'resolved' || status === 'dismissed') {
    dispute.resolvedBy = req.user._id;
    dispute.resolvedAt = new Date();
  }
  await dispute.save();

  await logAdminAction(req, {
    action: `DISPUTE_${status.toUpperCase()}`,
    targetType: 'dispute',
    targetId: dispute._id,
    reason: resolutionNotes?.trim() || '',
    metadata: { disputeCode: dispute.disputeCode, orderCode: dispute.orderId?.orderCode },
  });

  await createNotification({
    userId: dispute.raisedByUserId,
    role: dispute.raisedByRole,
    type: 'dispute_updated',
    title: `Dispute ${dispute.disputeCode} ${status}`,
    message: resolutionNotes?.trim() || `Your dispute status was updated to ${status}.`,
    orderId: dispute.orderId?._id || null,
  });

  res.status(200).json({
    success: true,
    message: `Dispute ${dispute.disputeCode} updated to ${status}.`,
    dispute,
  });
});

const getAdminAnalytics = asyncHandler(async (req, res) => {
  const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

  const [dailyOrders, monthlyOrders, statusDistribution, topPartners, earningsSummary] =
    await Promise.all([
      Order.aggregate([
        { $match: { createdAt: { $gte: fourteenDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            total: { $sum: 1 },
            delivered: {
              $sum: { $cond: [{ $eq: ['$status', ORDER_STATUS.DELIVERED] }, 1, 0] },
            },
            cancelled: {
              $sum: { $cond: [{ $eq: ['$status', ORDER_STATUS.CANCELLED] }, 1, 0] },
            },
            revenue: { $sum: '$deliveryFee' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Order.aggregate([
        { $match: { createdAt: { $gte: sixMonthsAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            total: { $sum: 1 },
            delivered: {
              $sum: { $cond: [{ $eq: ['$status', ORDER_STATUS.DELIVERED] }, 1, 0] },
            },
            grossValue: { $sum: '$deliveryFee' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Order.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Partner.find({ verificationStatus: 'approved' })
        .sort({ completedDeliveries: -1, ratingAverage: -1 })
        .limit(8)
        .populate('userId', 'name email phone'),
      Earnings.aggregate([
        {
          $group: {
            _id: null,
            grossDeliveryFees: { $sum: '$deliveryFee' },
            partnerPayouts: { $sum: '$netEarning' },
            platformCommission: { $sum: '$platformCommission' },
            recordedOrders: { $sum: 1 },
          },
        },
      ]),
    ]);

  const statusMap = statusDistribution.reduce((acc, row) => {
    acc[row._id] = row.count;
    return acc;
  }, {});

  const delivered = statusMap[ORDER_STATUS.DELIVERED] || 0;
  const cancelled = statusMap[ORDER_STATUS.CANCELLED] || 0;
  const completionRate =
    delivered + cancelled > 0
      ? Number(((delivered / (delivered + cancelled)) * 100).toFixed(1))
      : 0;

  res.status(200).json({
    success: true,
    completionRate,
    dailyOrders: dailyOrders.map((d) => ({
      date: d._id,
      total: d.total,
      delivered: d.delivered,
      cancelled: d.cancelled,
      revenue: d.revenue,
    })),
    monthlyOrders: monthlyOrders.map((m) => ({
      month: m._id,
      total: m.total,
      delivered: m.delivered,
      grossValue: m.grossValue,
    })),
    statusDistribution: statusDistribution.map((s) => ({
      status: s._id,
      count: s.count,
    })),
    partnerPerformance: topPartners.map((p) => ({
      id: p._id,
      name: p.userId?.name || 'Partner',
      vehicleType: p.vehicleType,
      completedDeliveries: p.completedDeliveries,
      totalEarnings: p.totalEarnings,
      ratingAverage: p.ratingAverage,
      isOnline: p.isOnline,
    })),
    earningsReport: earningsSummary[0] || {
      grossDeliveryFees: 0,
      partnerPayouts: 0,
      platformCommission: 0,
      recordedOrders: 0,
    },
  });
});

const getAuditLogs = asyncHandler(async (req, res) => {
  const logs = await AuditLog.find()
    .sort({ createdAt: -1 })
    .limit(50)
    .populate('adminUserId', 'name email');

  res.status(200).json({
    success: true,
    logs,
  });
});

module.exports = {
  getAdminDashboard,
  getAdminUsers,
  updateUserStatus,
  getAdminPartners,
  approvePartner,
  rejectPartner,
  getAdminBusinesses,
  getAdminOrders,
  getAdminDisputes,
  resolveDispute,
  getAdminAnalytics,
  getAuditLogs,
};
