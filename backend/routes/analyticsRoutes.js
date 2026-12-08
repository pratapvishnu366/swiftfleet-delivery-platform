const express = require('express');
const analyticsController = require('../controllers/analyticsController');
const adminController = require('../controllers/adminController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

// Role-scoped overview for admin, business, or partner
router.get('/overview', analyticsController.getAnalyticsOverview);

// Admin-only detailed platform analytics
router.get('/platform', authorize('admin'), adminController.getAdminAnalytics);
router.get('/summary', authorize('admin'), analyticsController.getSystemSummary);

module.exports = router;
