/**
 * JWT authentication. Tokens travel in the `Authorization: Bearer <token>` header
 * (never in cookies or query strings), so they are not sent automatically by the
 * browser and are immune to CSRF.
 */
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

export function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  });
}

/** Verify a raw token and load the (still-existing) user. Shared by HTTP and Socket.io. */
export async function userFromToken(token) {
  if (!token) throw ApiError.unauthorized();
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch (err) {
    throw ApiError.unauthorized(
      err.name === 'TokenExpiredError' ? 'Your session has expired. Please log in again.' : 'Invalid authentication token.'
    );
  }
  const user = await User.findById(payload.sub);
  if (!user) throw ApiError.unauthorized('Account no longer exists.');
  return user;
}

/** Require a valid JWT; attaches `req.user`. → 401 otherwise. */
export async function protect(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  req.user = await userFromToken(token);
  next();
}

/** Attach `req.user` when a valid token is present, but never reject the request. */
export async function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    try {
      req.user = await userFromToken(header.slice(7).trim());
    } catch {
      req.user = undefined;
    }
  }
  next();
}

/** Require role === 'admin'. Must run after `protect`. → 403 otherwise. */
export function requireAdmin(req, _res, next) {
  if (req.user?.role !== 'admin') throw ApiError.forbidden('Admin access only.');
  next();
}
