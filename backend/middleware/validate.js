const { validationResult } = require('express-validator');
const AppError = require('../utils/AppError');

function validateRequest(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const formatted = errors.array().map((e) => ({
      field: e.path,
      message: e.msg,
    }));
    return next(
      new AppError(formatted[0]?.message || 'Validation failed', 400, 'VALIDATION_ERROR', formatted)
    );
  }
  next();
}

module.exports = { validateRequest };
