const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { User } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      tv: user.tokenVersion || 0,
      type: 'access',
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

function signRefreshToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      tv: user.tokenVersion || 0,
      jti: crypto.randomBytes(12).toString('hex'),
      type: 'refresh',
    },
    config.jwtRefreshSecret,
    { expiresIn: config.jwtRefreshExpiresIn }
  );
}

function verifyRefreshToken(refreshToken) {
  try {
    const decoded = jwt.verify(refreshToken, config.jwtRefreshSecret);
    if (decoded.type !== 'refresh') {
      throw new AppError('Invalid refresh token type.', 401, 'INVALID_REFRESH_TOKEN');
    }
    return decoded;
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err.name === 'TokenExpiredError') {
      throw new AppError('Refresh session expired. Please log in again.', 401, 'REFRESH_TOKEN_EXPIRED');
    }
    throw new AppError('Invalid refresh token.', 401, 'INVALID_REFRESH_TOKEN');
  }
}

function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies && req.cookies.sf_token) {
    return req.cookies.sf_token;
  }
  return null;
}

const authenticate = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) {
    throw new AppError('Authentication required. Please log in.', 401, 'UNAUTHORIZED');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, config.jwtSecret);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError('Your session has expired. Please log in again.', 401, 'TOKEN_EXPIRED');
    }
    throw new AppError('Invalid authentication token.', 401, 'INVALID_TOKEN');
  }

  if (decoded.type && decoded.type !== 'access') {
    throw new AppError('Invalid access token.', 401, 'INVALID_TOKEN');
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new AppError('Account no longer exists.', 401, 'USER_NOT_FOUND');
  }
  if (user.status === 'suspended') {
    throw new AppError('Your account has been suspended. Contact support.', 403, 'ACCOUNT_SUSPENDED');
  }
  if ((user.tokenVersion || 0) !== (decoded.tv || 0)) {
    throw new AppError('Session has been invalidated. Please log in again.', 401, 'SESSION_REVOKED');
  }

  req.user = user;
  req.token = token;
  next();
});

const authorize = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(
      new AppError(
        'You do not have permission to perform this action.',
        403,
        'FORBIDDEN'
      )
    );
  }
  next();
};

module.exports = {
  signToken: signAccessToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  extractToken,
  authenticate,
  authorize,
};
