const express = require('express');
const { body } = require('express-validator');
const partnerController = require('../controllers/partnerController');
const { authenticate, authorize } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const { validateRequest } = require('../middleware/validate');

const router = express.Router();

// Authenticated document access (owner partner or admin only)
router.get(
  '/documents/:filename',
  authenticate,
  authorize('partner', 'admin'),
  partnerController.getPrivateDocument
);

// Partner-only routes
router.use(authenticate, authorize('partner'));

router.get('/profile', partnerController.getPartnerProfile);
router.patch(
  '/profile',
  [
    body('name').optional().isLength({ min: 2, max: 100 }),
    body('phone').optional().isLength({ min: 7, max: 20 }),
    body('vehicleType')
      .optional()
      .isIn(['bike', 'scooter', 'ev_bike', 'van', 'cycle']),
  ],
  validateRequest,
  partnerController.updatePartnerProfile
);

router.patch(
  '/availability',
  [body('isOnline').isBoolean().withMessage('isOnline must be true or false')],
  validateRequest,
  partnerController.toggleAvailability
);

router.post(
  '/verification',
  upload.array('documents', 4),
  partnerController.submitVerification
);

router.patch('/location', partnerController.updateLocation);
router.get('/performance', partnerController.getPerformanceReport);

module.exports = router;
