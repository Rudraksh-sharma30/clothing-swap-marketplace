import { User } from '../models/User.js';
import { signToken } from '../middleware/auth.js';
import { ApiError, sendSuccess } from '../utils/ApiError.js';
import { assertValid, validateLogin, validateProfileUpdate, validateRegister } from '../utils/validators.js';

/** POST /api/auth/register — create an account (always role "user") and return a JWT. */
export async function register(req, res) {
  const input = assertValid(validateRegister(req.body));
  if (await User.exists({ email: input.email })) {
    throw new ApiError(409, 'An account with this email already exists.', { email: 'An account with this email already exists.' });
  }
  // Role is never taken from the request body — admins are created by the seed script only.
  const user = await User.create({ ...input, role: 'user' });
  sendSuccess(res, { token: signToken(user), user }, 'Account created successfully.', 201);
}

/** POST /api/auth/login — verify credentials and return a JWT. */
export async function login(req, res) {
  const { email, password } = assertValid(validateLogin(req.body));
  const user = await User.findOne({ email }).select('+password');
  // Same message for unknown email and wrong password, to avoid account enumeration.
  if (!user || !(await user.comparePassword(password))) {
    throw ApiError.unauthorized('Invalid email or password.');
  }
  sendSuccess(res, { token: signToken(user), user }, 'Logged in successfully.');
}

/** GET /api/users/me */
export async function getMe(req, res) {
  sendSuccess(res, { user: req.user });
}

/** PUT /api/users/me — update profile fields and optionally change password. */
export async function updateMe(req, res) {
  const input = assertValid(validateProfileUpdate(req.body));
  const user = await User.findById(req.user._id).select('+password');

  if (input.newPassword) {
    if (!(await user.comparePassword(input.currentPassword))) {
      throw ApiError.badRequest('Current password is incorrect.', { currentPassword: 'Current password is incorrect.' });
    }
    user.password = input.newPassword; // hashed by the pre-save hook
  }
  for (const key of ['name', 'phone', 'city', 'area', 'bio']) {
    if (input[key] !== undefined) user[key] = input[key];
  }
  await user.save();
  sendSuccess(res, { user }, 'Profile updated.');
}
