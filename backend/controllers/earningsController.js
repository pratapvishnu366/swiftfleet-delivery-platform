const { Partner, Order, Earnings, Transaction } = require('../models');
const { ORDER_STATUS } = require('../utils/orderLifecycle');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const getEarningsList = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, from, to } = req.query;
  const filter = {};

  if (req.user.role === 'partner') {
    const partner = await Partner.findOne({ userId: req.user._id }).select('_id');
    if (!partner) throw new AppError('Partner profile not found.', 404, 'PARTNER_NOT_FOUND');
    filter.partnerId = partner._id;
  } else if (req.user.role !== 'admin') {
    throw new AppError('Forbidden.', 403, 'FORBIDDEN');
  }

  if (from || to) {
    filter.earnedAt = {};
    if (from) filter.earnedAt.$gte = new Date(from);
    if (to) filter.earnedAt.$lte = new Date(to);
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));

  const txFilter = filter.partnerId ? { partnerId: filter.partnerId, type: 'partner_earning' } : {};

  const [earnings, total, transactions] = await Promise.all([
    Earnings.find(filter)
      .sort({ earnedAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate('orderId', 'orderCode pickup.address drop.address distanceKm priority status'),
    Earnings.countDocuments(filter),
    Transaction.find(txFilter).sort({ createdAt: -1 }).limit(30),
  ]);

  res.status(200).json({
    success: true,
    earnings,
    transactions,
    ledgerNote:
      'Internal earnings ledger records verified completed delivery payouts. Automated bank transfers are scheduled outside Phase 1.',
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  });
});

const getEarningsSummary = asyncHandler(async (req, res) => {
  const match = {};
  if (req.user.role === 'partner') {
    const partner = await Partner.findOne({ userId: req.user._id }).select('_id');
    if (!partner) throw new AppError('Partner profile not found.', 404, 'PARTNER_NOT_FOUND');
    match.partnerId = partner._id;
  } else if (req.user.role !== 'admin') {
    throw new AppError('Forbidden.', 403, 'FORBIDDEN');
  }

  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const activeOrderMatch = {
    ...(match.partnerId ? { assignedPartnerId: match.partnerId } : {}),
    status: { $in: [ORDER_STATUS.ASSIGNED, ORDER_STATUS.PICKED_UP, ORDER_STATUS.IN_TRANSIT] },
  };

  const [overall, daily, weekly, monthly, trend, estimatedActive] = await Promise.all([
    Earnings.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalNetEarnings: { $sum: '$netEarning' },
          totalDeliveryFees: { $sum: '$deliveryFee' },
          totalPlatformCommission: { $sum: '$platformCommission' },
          completedOrders: { $sum: 1 },
          totalDistanceKm: { $sum: '$distanceKm' },
        },
      },
    ]),
    Earnings.aggregate([
      { $match: { ...match, earnedAt: { $gte: startOfDay } } },
      { $group: { _id: null, net: { $sum: '$netEarning' }, orders: { $sum: 1 } } },
    ]),
    Earnings.aggregate([
      { $match: { ...match, earnedAt: { $gte: startOfWeek } } },
      { $group: { _id: null, net: { $sum: '$netEarning' }, orders: { $sum: 1 } } },
    ]),
    Earnings.aggregate([
      { $match: { ...match, earnedAt: { $gte: startOfMonth } } },
      { $group: { _id: null, net: { $sum: '$netEarning' }, orders: { $sum: 1 } } },
    ]),
    Earnings.aggregate([
      {
        $match: {
          ...match,
          earnedAt: { $gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$earnedAt' } },
          netEarning: { $sum: '$netEarning' },
          deliveryFee: { $sum: '$deliveryFee' },
          deliveries: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Order.aggregate([
      { $match: activeOrderMatch },
      { $group: { _id: null, estimatedNet: { $sum: '$partnerPayout' }, count: { $sum: 1 } } },
    ]),
  ]);

  const base = overall[0] || {
    totalNetEarnings: 0,
    totalDeliveryFees: 0,
    totalPlatformCommission: 0,
    completedOrders: 0,
    totalDistanceKm: 0,
  };

  res.status(200).json({
    success: true,
    summary: {
      totalEarnings: base.totalNetEarnings,
      finalizedEarnings: base.totalNetEarnings,
      estimatedActiveEarnings: estimatedActive[0]?.estimatedNet || 0,
      estimatedActiveOrders: estimatedActive[0]?.count || 0,
      totalDeliveryFees: base.totalDeliveryFees,
      totalPlatformCommission: base.totalPlatformCommission,
      completedOrders: base.completedOrders,
      totalDistanceKm: Number((base.totalDistanceKm || 0).toFixed(1)),
      averagePerOrder:
        base.completedOrders > 0 ? Math.round(base.totalNetEarnings / base.completedOrders) : 0,
      dailyEarnings: daily[0]?.net || 0,
      dailyDeliveries: daily[0]?.orders || 0,
      weeklyEarnings: weekly[0]?.net || 0,
      weeklyDeliveries: weekly[0]?.orders || 0,
      monthlyEarnings: monthly[0]?.net || 0,
      monthlyDeliveries: monthly[0]?.orders || 0,
    },
    trend: trend.map((row) => ({
      date: row._id,
      netEarning: row.netEarning,
      deliveryFee: row.deliveryFee,
      deliveries: row.deliveries,
    })),
  });
});

module.exports = { getEarningsList, getEarningsSummary };
