const express = require('express');
const { body } = require('express-validator');
const adminController = require('../controllers/adminController');
const { authenticate, authorize } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');

const router = express.Router();

router.use(authenticate, authorize('admin'));

router.get('/dashboard', adminController.getAdminDashboard);
router.get('/users', adminController.getAdminUsers);
router.patch(
  '/users/:id/status',
  [body('status').isIn(['active', 'suspended']).withMessage('Valid status required')],
  validateRequest,
  adminController.updateUserStatus
);

router.get('/partners', adminController.getAdminPartners);
router.patch('/partners/:id/approve', adminController.approvePartner);
router.patch(
  '/partners/:id/reject',
  [body('reason').isLength({ min: 5, max: 500 }).withMessage('Rejection reason is required')],
  validateRequest,
  adminController.rejectPartner
);

router.get('/businesses', adminController.getAdminBusinesses);
router.get('/orders', adminController.getAdminOrders);

router.get('/disputes', adminController.getAdminDisputes);
router.patch(
  '/disputes/:id',
  [
    body('status').isIn(['investigating', 'resolved', 'dismissed']),
    body('resolutionNotes').optional().isLength({ max: 1000 }),
  ],
  validateRequest,
  adminController.resolveDispute
);

router.get('/analytics', adminController.getAdminAnalytics);
router.get('/audit-logs', adminController.getAuditLogs);

module.exports = router;
