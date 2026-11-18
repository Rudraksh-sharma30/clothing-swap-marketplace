/**
 * Operational error carrying an HTTP status. Throw it anywhere in a route
 * (Express 5 forwards rejected promises) and the global handler formats it.
 */
export class ApiError extends Error {
  constructor(statusCode, message, errors) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors; // optional { field: message } map for form validation
  }

  static badRequest(msg, errors) { return new ApiError(400, msg, errors); }
  static unauthorized(msg = 'Authentication required. Please log in.') { return new ApiError(401, msg); }
  static forbidden(msg = 'You do not have permission to perform this action.') { return new ApiError(403, msg); }
  static notFound(msg = 'Resource not found.') { return new ApiError(404, msg); }
  static conflict(msg) { return new ApiError(409, msg); }
}

/** Send the standard success envelope: { success, message, data }. */
export function sendSuccess(res, data = null, message = 'OK', status = 200) {
  return res.status(status).json({ success: true, message, data });
}
