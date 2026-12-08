const crypto = require('crypto');
const { User, Partner, Business } = require('../models');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} = require('../middleware/auth');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { isAdult } = require('../utils/age');
const { sendPasswordResetInstructions } = require('../services/emailService');
const config = require('../config/env');

const ALLOWED_PUBLIC_ROLES = ['partner', 'business'];

function setSessionCookies(res, accessToken, refreshToken) {
  const baseCookie = {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: config.isProduction ? 'none' : 'lax',
  };

  res.cookie('sf_token', accessToken, {
    ...baseCookie,
    maxAge: 60 * 60 * 1000, // 1 hour
  });
  res.cookie('sf_refresh_token', refreshToken, {
    ...baseCookie,
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });
}

function clearSessionCookies(res) {
  const baseCookie = {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: config.isProduction ? 'none' : 'lax',
  };
  res.clearCookie('sf_token', baseCookie);
  res.clearCookie('sf_refresh_token', { ...baseCookie, path: '/api/auth' });
}

async function buildProfilePayload(user) {
  let profile = null;
  let accountState = {
    status: user.status,
    verificationStatus: 'not_applicable',
    isEligibleToOperate: user.status === 'active',
  };

  if (user.role === 'partner') {
    profile = await Partner.findOne({ userId: user._id }).populate(
      'currentOrderId',
      'orderCode status'
    );
    const adultOk = profile ? isAdult(profile.dateOfBirth, 18) : false;
    accountState = {
      status: user.status,
      verificationStatus: profile?.verificationStatus || 'pending',
      isAdult: adultOk,
      isEligibleToOperate:
        user.status === 'active' &&
        adultOk &&
        profile?.verificationStatus === 'approved',
    };
  } else if (user.role === 'business') {
    profile = await Business.findOne({ userId: user._id });
  }

  return {
    user: user.toSafeJSON(),
    profile,
    accountState,
  };
}

const register = asyncHandler(async (req, res) => {
  const {
    accountType,
    role: requestedRole,
    name,
    email,
    phone,
    password,
    address,
    city,
    // Partner fields
    dateOfBirth,
    vehicleType,
    vehicleNumber,
    licenseNumber,
    idProofType,
    idProofNumber,
    // Business fields
    companyName,
    contactPerson,
    businessCategory,
    gstNumber,
    defaultPickupLocation,
  } = req.body;

  // Reject any attempt to register as admin across either role or accountType
  const rawAccountType = (accountType || '').toString().toLowerCase().trim();
  const rawRole = (requestedRole || '').toString().toLowerCase().trim();
  if (rawAccountType === 'admin' || rawRole === 'admin') {
    throw new AppError(
      'Public administrator registration is strictly prohibited.',
      403,
      'ADMIN_REGISTRATION_FORBIDDEN'
    );
  }
  if (rawAccountType && rawRole && rawAccountType !== rawRole) {
    throw new AppError(
      'Conflicting role fields detected in registration payload.',
      400,
      'INVALID_ROLE'
    );
  }

  const resolvedRole = rawAccountType || rawRole;
  if (!ALLOWED_PUBLIC_ROLES.includes(resolvedRole)) {
    throw new AppError(
      'Invalid registration role. Choose either partner or business.',
      400,
      'INVALID_ROLE'
    );
  }

  const normalizedEmail = email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError('An account with this email already exists.', 409, 'EMAIL_TAKEN');
  }

  if (resolvedRole === 'partner') {
    if (!name || name.trim().length < 2) {
      throw new AppError('Full name is required for partner registration.', 400, 'NAME_REQUIRED');
    }
    if (!dateOfBirth) {
      throw new AppError('Date of birth is required for partner registration.', 400, 'DOB_REQUIRED');
    }
    if (!isAdult(dateOfBirth, 18)) {
      throw new AppError(
        'Delivery partners must be at least 18 years old.',
        400,
        'UNDERAGE_PARTNER'
      );
    }
    if (!address || address.trim().length < 5) {
      throw new AppError('Residential address is required for partners.', 400, 'ADDRESS_REQUIRED');
    }
  }

  if (resolvedRole === 'business') {
    if (!companyName || companyName.trim().length < 2) {
      throw new AppError('Company name is required for business registration.', 400, 'COMPANY_REQUIRED');
    }
    if (!address || address.trim().length < 5) {
      throw new AppError('Business address is required.', 400, 'ADDRESS_REQUIRED');
    }
  }

  const passwordHash = await User.hashPassword(password);
  const displayName = resolvedRole === 'business' ? contactPerson || name || companyName : name;

  const user = await User.create({
    name: displayName.trim(),
    email: normalizedEmail,
    phone: phone.trim(),
    passwordHash,
    role: resolvedRole,
    status: 'active',
    lastLoginAt: new Date(),
  });

  try {
    if (resolvedRole === 'partner') {
      await Partner.create({
        userId: user._id,
        address: address.trim(),
        city: city?.trim() || 'Bengaluru',
        dateOfBirth: new Date(dateOfBirth),
        vehicleType: vehicleType || 'bike',
        vehicleNumber: vehicleNumber?.trim().toUpperCase() || '',
        licenseNumber: licenseNumber?.trim().toUpperCase() || '',
        idProofType: idProofType || 'driving_license',
        idProofNumber: idProofNumber?.trim() || '',
        verificationStatus: 'pending',
        isOnline: false,
        isAvailable: false,
      });
    } else if (resolvedRole === 'business') {
      const businessDoc = {
        userId: user._id,
        companyName: companyName.trim(),
        contactPerson: (contactPerson || name || companyName).trim(),
        businessCategory: businessCategory || 'retail',
        gstNumber: gstNumber?.trim().toUpperCase() || '',
        address: address.trim(),
        city: city?.trim() || 'Bengaluru',
      };
      if (
        defaultPickupLocation &&
        Array.isArray(defaultPickupLocation.coordinates) &&
        defaultPickupLocation.coordinates.length === 2
      ) {
        businessDoc.defaultPickupLocation = {
          type: 'Point',
          coordinates: defaultPickupLocation.coordinates.map(Number),
        };
      }
      await Business.create(businessDoc);
    }
  } catch (err) {
    await User.deleteOne({ _id: user._id });
    throw err;
  }

  const token = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  setSessionCookies(res, token, refreshToken);

  const payload = await buildProfilePayload(user);
  res.status(201).json({
    success: true,
    message:
      resolvedRole === 'partner'
        ? 'Partner account registered. Upload your verification documents to get approved.'
        : 'Business account registered successfully.',
    token,
    refreshToken,
    ...payload,
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (!user) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  if (user.status === 'suspended') {
    throw new AppError(
      'Your account has been suspended by an administrator.',
      403,
      'ACCOUNT_SUSPENDED'
    );
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  setSessionCookies(res, token, refreshToken);

  const payload = await buildProfilePayload(user);
  res.status(200).json({
    success: true,
    message: 'Logged in successfully.',
    token,
    refreshToken,
    ...payload,
  });
});

const refreshSession = asyncHandler(async (req, res) => {
  const incomingRefreshToken =
    req.cookies?.sf_refresh_token || req.body?.refreshToken || null;

  if (!incomingRefreshToken) {
    throw new AppError('Refresh token is required.', 401, 'REFRESH_TOKEN_MISSING');
  }

  const decoded = verifyRefreshToken(incomingRefreshToken);
  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new AppError('Account no longer exists.', 401, 'USER_NOT_FOUND');
  }
  if (user.status === 'suspended') {
    clearSessionCookies(res);
    throw new AppError('Your account has been suspended. Contact support.', 403, 'ACCOUNT_SUSPENDED');
  }
  if ((user.tokenVersion || 0) !== (decoded.tv || 0)) {
    clearSessionCookies(res);
    throw new AppError('Session has been revoked. Please log in again.', 401, 'SESSION_REVOKED');
  }

  const token = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  setSessionCookies(res, token, refreshToken);

  const payload = await buildProfilePayload(user);
  res.status(200).json({
    success: true,
    message: 'Session refreshed.',
    token,
    refreshToken,
    ...payload,
  });
});

const logout = asyncHandler(async (req, res) => {
  if (req.user) {
    await User.findByIdAndUpdate(req.user._id, { $inc: { tokenVersion: 1 } });
  }
  clearSessionCookies(res);
  res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
});

const getProfile = asyncHandler(async (req, res) => {
  const payload = await buildProfilePayload(req.user);
  res.status(200).json({
    success: true,
    ...payload,
  });
});

const updateAccountProfile = asyncHandler(async (req, res) => {
  // Explicitly reject privilege escalation attempts via profile updates
  const forbiddenFields = ['role', 'status', 'tokenVersion', 'passwordHash', 'verificationStatus'];
  const attempted = forbiddenFields.filter((f) => req.body[f] !== undefined);
  if (attempted.length > 0) {
    throw new AppError(
      `Cannot modify restricted account field(s): ${attempted.join(', ')}.`,
      403,
      'PRIVILEGE_ESCALATION_FORBIDDEN'
    );
  }

  const { name, phone, avatarUrl } = req.body;
  const updates = {};
  if (name) updates.name = name.trim();
  if (phone) updates.phone = phone.trim();
  if (avatarUrl !== undefined) updates.avatarUrl = avatarUrl;

  const user = await User.findByIdAndUpdate(req.user._id, { $set: updates }, { new: true });
  const payload = await buildProfilePayload(user);

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully.',
    ...payload,
  });
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!user) {
    throw new AppError('Account not found.', 404, 'USER_NOT_FOUND');
  }

  const isCurrentValid = await user.comparePassword(currentPassword);
  if (!isCurrentValid) {
    throw new AppError('Current password is incorrect.', 400, 'INVALID_CURRENT_PASSWORD');
  }

  if (currentPassword === newPassword) {
    throw new AppError(
      'New password must be different from your current password.',
      400,
      'PASSWORD_UNCHANGED'
    );
  }

  user.passwordHash = await User.hashPassword(newPassword);
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  const token = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  setSessionCookies(res, token, refreshToken);

  res.status(200).json({
    success: true,
    message: 'Password changed successfully. Previous sessions have been revoked.',
    token,
    refreshToken,
  });
});

const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });

  const genericMessage =
    'If an account matches that email, password reset instructions have been issued.';

  if (!user || user.status === 'suspended') {
    return res.status(200).json({
      success: true,
      message: genericMessage,
    });
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresMinutes = config.passwordResetExpiresMinutes || 30;

  user.resetPasswordToken = hashedToken;
  user.resetPasswordExpires = new Date(Date.now() + expiresMinutes * 60 * 1000);
  await user.save();

  await sendPasswordResetInstructions({
    email: user.email,
    resetToken: rawToken,
    expiresMinutes,
  });

  // Never expose raw reset tokens in API responses
  res.status(200).json({
    success: true,
    message: genericMessage,
  });
});

const resetPassword = asyncHandler(async (req, res) => {
  const { token, newPassword } = req.body;
  const hashedToken = crypto.createHash('sha256').update(token.trim()).digest('hex');

  const user = await User.findOne({
    resetPasswordToken: hashedToken,
    resetPasswordExpires: { $gt: new Date() },
  }).select('+resetPasswordToken +resetPasswordExpires');

  if (!user) {
    throw new AppError('Invalid or expired password reset token.', 400, 'INVALID_RESET_TOKEN');
  }

  if (user.status === 'suspended') {
    throw new AppError('Suspended accounts cannot reset passwords.', 403, 'ACCOUNT_SUSPENDED');
  }

  user.passwordHash = await User.hashPassword(newPassword);
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  clearSessionCookies(res);

  res.status(200).json({
    success: true,
    message: 'Password has been reset successfully. Please log in with your new password.',
  });
});

module.exports = {
  register,
  login,
  refreshSession,
  logout,
  getProfile,
  updateAccountProfile,
  changePassword,
  forgotPassword,
  resetPassword,
};
