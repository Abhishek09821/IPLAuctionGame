const { env } = require('../config/env');

class AppError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
  }
}

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

function errorHandler(err, _req, res, _next) {
  const status = err.statusCode || err.status || 500;
  const isServerError = status >= 500;

  if (isServerError) {
    console.error('[server:error]', err);
  }

  const message =
    env.isProduction && isServerError
      ? 'Internal server error'
      : err.message || 'Unexpected server error';

  res.status(status).json({ error: message });
}

module.exports = {
  AppError,
  asyncHandler,
  notFoundHandler,
  errorHandler,
};

