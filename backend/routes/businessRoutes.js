const express = require('express');
const { body } = require('express-validator');
const businessController = require('../controllers/businessController');
const { authenticate, authorize } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');

const router = express.Router();

router.use(authenticate, authorize('business'));

router.get('/dashboard', businessController.getBusinessDashboard);
router.get('/profile', businessController.getBusinessProfile);
router.patch(
  '/profile',
  [
    body('companyName').optional().isLength({ min: 2, max: 140 }),
    body('contactPerson').optional().isLength({ min: 2, max: 100 }),
  ],
  validateRequest,
  businessController.updateBusinessProfile
);
router.get('/nearby-partners', businessController.getNearbyEligiblePartners);
router.get('/orders', businessController.getBusinessOrders);
router.post(
  '/orders',
  [
    body('pickup.address').notEmpty().withMessage('Pickup address is required'),
    body('drop.address').notEmpty().withMessage('Drop address is required'),
    body('recipient.name').notEmpty().withMessage('Recipient name is required'),
    body('recipient.phone').notEmpty().withMessage('Recipient phone is required'),
    body('packageDetails.description').notEmpty().withMessage('Package description is required'),
    body('priority').optional().isIn(['standard', 'express', 'urgent']),
    body('matchingMode').optional().isIn(['auto', 'manual']),
  ],
  validateRequest,
  businessController.createBusinessOrder
);

module.exports = router;
