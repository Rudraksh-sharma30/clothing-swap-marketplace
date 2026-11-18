/**
 * Small, dependency-free validators. Each `validateX(body)` returns
 * `{ value, errors }` — `errors` is a { field: message } map (empty when valid)
 * and `value` contains only the whitelisted, trimmed fields.
 */
import mongoose from 'mongoose';
import { ApiError } from './ApiError.js';
import { CLOTHING_TYPES, CONDITIONS, GENDERS, MAX_MESSAGE_LENGTH } from './constants.js';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PHONE_RE = /^\+?[0-9][0-9\s-]{6,18}$/;

const str = (v) => (typeof v === 'string' ? v.trim() : v === undefined || v === null ? '' : String(v).trim());

/** Throw a 400 with field errors if any were collected. */
export function assertValid({ value, errors }) {
  if (Object.keys(errors).length) {
    const first = Object.values(errors)[0];
    throw ApiError.badRequest(`Validation failed: ${first}`, errors);
  }
  return value;
}

export function isObjectId(id) {
  return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id) && /^[a-f\d]{24}$/i.test(id);
}

export function assertObjectId(id, label = 'id') {
  if (!isObjectId(id)) throw ApiError.badRequest(`Invalid ${label}.`);
  return id;
}

/** Shared length checker. */
function checkLen(errors, field, val, { min = 0, max, label, required = false }) {
  if (!val) {
    if (required) errors[field] = `${label} is required.`;
    return;
  }
  if (val.length < min) errors[field] = `${label} must be at least ${min} characters.`;
  else if (max && val.length > max) errors[field] = `${label} must be at most ${max} characters.`;
}

export function validateRegister(body = {}) {
  const errors = {};
  const value = {
    name: str(body.name),
    email: str(body.email).toLowerCase(),
    password: typeof body.password === 'string' ? body.password : '',
    phone: str(body.phone),
    city: str(body.city),
    area: str(body.area),
    bio: str(body.bio),
  };
  checkLen(errors, 'name', value.name, { min: 2, max: 60, label: 'Name', required: true });
  if (!value.email) errors.email = 'Email is required.';
  else if (!EMAIL_RE.test(value.email)) errors.email = 'Please enter a valid email address.';
  if (!value.password) errors.password = 'Password is required.';
  else if (value.password.length < 8) errors.password = 'Password must be at least 8 characters.';
  else if (value.password.length > 128) errors.password = 'Password must be at most 128 characters.';
  if (!value.phone) errors.phone = 'Phone number is required.';
  else if (!PHONE_RE.test(value.phone)) errors.phone = 'Please enter a valid phone number.';
  checkLen(errors, 'city', value.city, { min: 2, max: 50, label: 'City', required: true });
  checkLen(errors, 'area', value.area, { min: 2, max: 60, label: 'Area', required: true });
  checkLen(errors, 'bio', value.bio, { max: 300, label: 'Bio' });
  return { value, errors };
}

export function validateLogin(body = {}) {
  const errors = {};
  const value = {
    email: str(body.email).toLowerCase(),
    password: typeof body.password === 'string' ? body.password : '',
  };
  if (!value.email) errors.email = 'Email is required.';
  else if (!EMAIL_RE.test(value.email)) errors.email = 'Please enter a valid email address.';
  if (!value.password) errors.password = 'Password is required.';
  return { value, errors };
}

/** PUT /api/users/me — every field optional, but validated when present. */
export function validateProfileUpdate(body = {}) {
  const errors = {};
  const value = {};
  if (body.name !== undefined) {
    value.name = str(body.name);
    checkLen(errors, 'name', value.name, { min: 2, max: 60, label: 'Name', required: true });
  }
  if (body.phone !== undefined) {
    value.phone = str(body.phone);
    if (!value.phone) errors.phone = 'Phone number is required.';
    else if (!PHONE_RE.test(value.phone)) errors.phone = 'Please enter a valid phone number.';
  }
  if (body.city !== undefined) {
    value.city = str(body.city);
    checkLen(errors, 'city', value.city, { min: 2, max: 50, label: 'City', required: true });
  }
  if (body.area !== undefined) {
    value.area = str(body.area);
    checkLen(errors, 'area', value.area, { min: 2, max: 60, label: 'Area', required: true });
  }
  if (body.bio !== undefined) {
    value.bio = str(body.bio);
    checkLen(errors, 'bio', value.bio, { max: 300, label: 'Bio' });
  }
  if (body.newPassword !== undefined && body.newPassword !== '') {
    value.newPassword = String(body.newPassword);
    value.currentPassword = String(body.currentPassword || '');
    if (value.newPassword.length < 8) errors.newPassword = 'New password must be at least 8 characters.';
    if (!value.currentPassword) errors.currentPassword = 'Current password is required to set a new password.';
  }
  return { value, errors };
}

/**
 * Listing create/update. With `partial: true` (updates) only provided fields are checked.
 * Note: estimatedSwapValue is NEVER accepted from the client — the server computes it.
 */
export function validateListing(body = {}, { partial = false } = {}) {
  const errors = {};
  const value = {};
  const fields = {
    title: { min: 3, max: 100, label: 'Title' },
    description: { min: 0, max: 1000, label: 'Description', optional: true },
    brand: { min: 1, max: 50, label: 'Brand' },
    size: { min: 1, max: 30, label: 'Size' },
    city: { min: 2, max: 50, label: 'City' },
    area: { min: 2, max: 60, label: 'Area' },
  };
  for (const [field, rule] of Object.entries(fields)) {
    if (partial && body[field] === undefined) continue;
    value[field] = str(body[field]);
    checkLen(errors, field, value[field], { ...rule, required: !rule.optional });
  }
  const enums = {
    clothingType: [CLOTHING_TYPES, 'Clothing type'],
    condition: [CONDITIONS, 'Condition'],
    gender: [GENDERS, 'Gender'],
  };
  for (const [field, [allowed, label]] of Object.entries(enums)) {
    if (partial && body[field] === undefined) continue;
    value[field] = str(body[field]);
    if (!value[field]) errors[field] = `${label} is required.`;
    else if (!allowed.includes(value[field])) errors[field] = `${label} must be one of: ${allowed.join(', ')}.`;
  }
  return { value, errors };
}

export function validateMessageText(text) {
  const t = str(text);
  if (!t) throw ApiError.badRequest('Message cannot be empty.');
  if (t.length > MAX_MESSAGE_LENGTH) throw ApiError.badRequest(`Message must be at most ${MAX_MESSAGE_LENGTH} characters.`);
  return t;
}

/** Escape user input before embedding it in a RegExp (prevents ReDoS / regex injection). */
export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
