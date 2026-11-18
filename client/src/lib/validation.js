/**
 * Client-side validation (mirrors the server rules for instant feedback).
 * Each validator returns an { field: message } object — empty when valid.
 */
import { CLOTHING_TYPES, CONDITIONS, GENDERS } from './constants.js';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PHONE_RE = /^\+?[0-9][0-9\s-]{6,18}$/;

const len = (v) => String(v || '').trim().length;

export function validateLogin({ email, password }) {
  const e = {};
  if (!len(email)) e.email = 'Email is required.';
  else if (!EMAIL_RE.test(email.trim())) e.email = 'Please enter a valid email address.';
  if (!password) e.password = 'Password is required.';
  return e;
}

export function validateProfile(f, { requirePassword = false } = {}) {
  const e = {};
  if (len(f.name) < 2) e.name = len(f.name) ? 'Name must be at least 2 characters.' : 'Name is required.';
  else if (len(f.name) > 60) e.name = 'Name must be at most 60 characters.';
  if (requirePassword) {
    if (!len(f.email)) e.email = 'Email is required.';
    else if (!EMAIL_RE.test(f.email.trim())) e.email = 'Please enter a valid email address.';
    if (!f.password) e.password = 'Password is required.';
    else if (f.password.length < 8) e.password = 'Password must be at least 8 characters.';
    if (f.confirmPassword !== undefined && f.confirmPassword !== f.password) e.confirmPassword = 'Passwords do not match.';
  }
  if (!len(f.phone)) e.phone = 'Phone number is required.';
  else if (!PHONE_RE.test(f.phone.trim())) e.phone = 'Please enter a valid phone number.';
  if (len(f.city) < 2) e.city = 'City is required.';
  if (len(f.area) < 2) e.area = 'Area is required.';
  if (len(f.bio) > 300) e.bio = 'Bio must be at most 300 characters.';
  return e;
}

export function validateListing(f, imageCount) {
  const e = {};
  if (len(f.title) < 3) e.title = len(f.title) ? 'Title must be at least 3 characters.' : 'Title is required.';
  else if (len(f.title) > 100) e.title = 'Title must be at most 100 characters.';
  if (len(f.description) > 1000) e.description = 'Description must be at most 1000 characters.';
  if (!CLOTHING_TYPES.includes(f.clothingType)) e.clothingType = 'Please choose a clothing type.';
  if (!len(f.brand)) e.brand = 'Brand is required.';
  if (!len(f.size)) e.size = 'Size is required.';
  if (!GENDERS.includes(f.gender)) e.gender = 'Please choose who it is for.';
  if (!CONDITIONS.includes(f.condition)) e.condition = 'Please choose a condition.';
  if (len(f.city) < 2) e.city = 'City is required.';
  if (len(f.area) < 2) e.area = 'Area is required.';
  if (imageCount < 1) e.images = 'Add at least one photo.';
  if (imageCount > 4) e.images = 'You can add at most 4 photos.';
  return e;
}
