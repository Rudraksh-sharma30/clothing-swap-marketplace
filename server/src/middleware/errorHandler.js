/**
 * 404 + global error handler. Every error leaves the API in the same envelope:
 *   { success: false, message, data: null, errors? }
 */
import multer from 'multer';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export function notFound(req, _res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  let status = err.statusCode || 500;
  let message = err.message || 'Something went wrong.';
  let errors = err.errors;

  if (err instanceof ApiError) {
    // already shaped
  } else if (err.name === 'ValidationError') {
    // Mongoose schema validation
    status = 400;
    errors = Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v.message]));
    message = `Validation failed: ${Object.values(errors)[0]}`;
  } else if (err.name === 'CastError') {
    status = 400;
    message = `Invalid ${err.path}.`;
    errors = undefined;
  } else if (err.code === 11000) {
    status = 409;
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    message = field === 'email' ? 'An account with this email already exists.' : `Duplicate value for ${field}.`;
    errors = { [field]: message };
  } else if (err instanceof multer.MulterError) {
    status = 400;
    message =
      err.code === 'LIMIT_FILE_SIZE' ? 'Each image must be 5 MB or smaller.'
      : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE' ? 'You can upload at most 4 images.'
      : err.message;
    errors = undefined;
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Malformed JSON body.';
  } else if (err.http_code) {
    // Cloudinary SDK error
    status = 502;
    message = `Image upload failed: ${err.message}`;
  }

  if (status >= 500) console.error('[error]', err);

  res.status(status).json({
    success: false,
    message: status >= 500 && env.NODE_ENV === 'production' && !(err instanceof ApiError) ? 'Internal server error.' : message,
    data: null,
    ...(errors ? { errors } : {}),
  });
}
