const { Order, Partner, Business, Earnings, User } = require('../models');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { ORDER_STATUS, ACTIVE_ORDER_STATUSES } = require('../utils/orderLifecycle');
const adminController = require('./adminController');

/**
 * Role-scoped analytics overview mounted at GET /api/analytics/overview
 */
const getAnalyticsOverview = asyncHandler(async (req, res) => {
  if (req.user.role === 'admin') {
    return adminController.getAdminAnalytics(req, res);
  }

  if (req.user.role === 'business') {
    const business = await Business.findOne({ userId: req.user._id });
    if (!business) {
      throw new AppError('Business profile not found.', 404, 'BUSINESS_NOT_FOUND');
    }

    const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const [statusBreakdown, dailyOrders] = await Promise.all([
      Order.aggregate([
        { $match: { businessId: business._id } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            spend: { $sum: '$deliveryFee' },
          },
        },
      ]),
      Order.aggregate([
        { $match: { businessId: business._id, createdAt: { $gte: fourteenDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            total: { $sum: 1 },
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

    const delivered = counts[ORDER_STATUS.DELIVERED] || 0;
    const cancelled = counts[ORDER_STATUS.CANCELLED] || 0;
    const completionRate =
      delivered + cancelled > 0
        ? Number(((delivered / (delivered + cancelled)) * 100).toFixed(1))
        : 0;

    return res.status(200).json({
      success: true,
      scope: 'business',
      completionRate,
      totalOrders: Object.values(counts).reduce((a, b) => a + b, 0),
      activeOrders: ACTIVE_ORDER_STATUSES.reduce((sum, s) => sum + (counts[s] || 0), 0),
      statusDistribution: statusBreakdown.map((s) => ({ status: s._id, count: s.count })),
      dailyOrders: dailyOrders.map((d) => ({
        date: d._id,
        total: d.total,
        delivered: d.delivered,
        spend: d.spend,
      })),
    });
  }

  if (req.user.role === 'partner') {
    const partner = await Partner.findOne({ userId: req.user._id });
    if (!partner) {
      throw new AppError('Partner profile not found.', 404, 'PARTNER_NOT_FOUND');
    }

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [dailyEarnings, orderBreakdown] = await Promise.all([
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
      Order.aggregate([
        { $match: { assignedPartnerId: partner._id } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

    return res.status(200).json({
      success: true,
      scope: 'partner',
      ratingAverage: partner.ratingAverage || 0,
      completedDeliveries: partner.completedDeliveries || 0,
      totalEarnings: partner.totalEarnings || 0,
      statusDistribution: orderBreakdown.map((s) => ({ status: s._id, count: s.count })),
      dailyEarnings: dailyEarnings.map((d) => ({
        date: d._id,
        deliveries: d.deliveries,
        earnings: d.earnings,
        distanceKm: Number((d.distanceKm || 0).toFixed(1)),
      })),
    });
  }

  throw new AppError('Unsupported role for analytics.', 403, 'FORBIDDEN');
});

/**
 * Lightweight system metrics for authenticated admins (GET /api/analytics/summary)
 */
const getSystemSummary = asyncHandler(async (req, res) => {
  const [users, partners, businesses, orders] = await Promise.all([
    User.countDocuments(),
    Partner.countDocuments(),
    Business.countDocuments(),
    Order.countDocuments(),
  ]);

  res.status(200).json({
    success: true,
    summary: { users, partners, businesses, orders },
  });
});

module.exports = {
  getAnalyticsOverview,
  getSystemSummary,
};
