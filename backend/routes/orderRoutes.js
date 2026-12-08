const express = require('express');
const { body } = require('express-validator');
const orderController = require('../controllers/orderController');
const { authenticate, authorize } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const { ORDER_STATUS } = require('../utils/orderLifecycle');

const router = express.Router();

router.use(authenticate);

router.get('/', orderController.getOrders);
router.get('/available', authorize('partner'), orderController.getAvailableOrders);
router.get('/:id', orderController.getOrderById);

router.post('/:id/accept', authorize('partner'), orderController.acceptOrder);
router.post('/:id/reject', authorize('partner'), orderController.rejectOrder);

router.patch(
  '/:id/status',
  authorize('partner'),
  [
    body('status')
      .isIn([ORDER_STATUS.PICKED_UP, ORDER_STATUS.IN_TRANSIT, ORDER_STATUS.DELIVERED])
      .withMessage('Invalid delivery status update'),
  ],
  validateRequest,
  orderController.updateOrderStatus
);

router.post(
  '/:id/cancel',
  authorize('business', 'admin'),
  [body('reason').optional().isLength({ max: 300 })],
  validateRequest,
  orderController.cancelOrder
);

router.post('/:id/rematch', authorize('business', 'admin'), orderController.retryMatching);

router.post(
  '/:id/review',
  authorize('business'),
  [
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
    body('comment').optional().isLength({ max: 500 }),
  ],
  validateRequest,
  orderController.submitOrderReview
);

router.post(
  '/:id/dispute',
  authorize('business', 'partner', 'admin'),
  [
    body('category')
      .isIn(['damaged_package', 'late_delivery', 'wrong_drop', 'fee_discrepancy', 'partner_conduct', 'other'])
      .withMessage('Valid dispute category is required'),
    body('description')
      .isLength({ min: 10, max: 1000 })
      .withMessage('Please describe the issue in at least 10 characters'),
  ],
  validateRequest,
  orderController.raiseDispute
);

module.exports = router;
