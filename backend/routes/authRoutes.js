const express = require('express');
const { body } = require('express-validator');
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const { authLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

const passwordPolicy = (fieldName = 'password') =>
  body(fieldName)
    .isLength({ min: 8, max: 128 })
    .withMessage('Password must be between 8 and 128 characters')
    .matches(/[A-Za-z]/)
    .withMessage('Password must include at least one letter')
    .matches(/\d/)
    .withMessage('Password must include at least one number');

router.post(
  '/register',
  authLimiter,
  [
    body('email').isEmail().withMessage('Valid email is required'),
    body('phone').isLength({ min: 7, max: 20 }).withMessage('Valid phone number is required'),
    passwordPolicy('password'),
  ],
  validateRequest,
  authController.register
);

router.post(
  '/login',
  authLimiter,
  [
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  validateRequest,
  authController.login
);

router.post('/refresh', authLimiter, authController.refreshSession);
router.post('/logout', authenticate, authController.logout);
router.get('/profile', authenticate, authController.getProfile);

router.patch(
  '/profile',
  authenticate,
  [
    body('name').optional().isLength({ min: 2, max: 100 }).withMessage('Name must be 2–100 characters'),
    body('phone').optional().isLength({ min: 7, max: 20 }).withMessage('Valid phone number is required'),
  ],
  validateRequest,
  authController.updateAccountProfile
);

router.patch(
  '/change-password',
  authenticate,
  [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    passwordPolicy('newPassword'),
  ],
  validateRequest,
  authController.changePassword
);

router.post(
  '/forgot-password',
  authLimiter,
  [body('email').isEmail().withMessage('Valid email is required')],
  validateRequest,
  authController.forgotPassword
);

router.post(
  '/reset-password',
  authLimiter,
  [
    body('token').notEmpty().withMessage('Reset token is required'),
    passwordPolicy('newPassword'),
  ],
  validateRequest,
  authController.resetPassword
);

module.exports = router;
