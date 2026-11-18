/**
 * All REST routes, mounted under /api by app.js.
 * Auth notes: `protect` → 401 without a valid JWT; `requireAdmin` → 403 for non-admins.
 */
import { Router } from 'express';
import { optionalAuth, protect, requireAdmin } from '../middleware/auth.js';
import { uploadImages } from '../middleware/upload.js';
import * as auth from '../controllers/authController.js';
import * as listings from '../controllers/listingController.js';
import * as swaps from '../controllers/swapController.js';
import * as value from '../controllers/valueController.js';
import * as admin from '../controllers/adminController.js';
import { sendSuccess } from '../utils/ApiError.js';
import { CLOTHING_TYPES, CONDITIONS, GENDERS, LISTING_STATUSES, SWAP_STATUSES } from '../utils/constants.js';

const router = Router();

// ---- Health + enums (lets the client build dropdowns from the server's source of truth)
router.get('/health', (_req, res) => sendSuccess(res, { status: 'ok', time: new Date().toISOString() }));
router.get('/meta', (_req, res) =>
  sendSuccess(res, { clothingTypes: CLOTHING_TYPES, conditions: CONDITIONS, genders: GENDERS, listingStatuses: LISTING_STATUSES, swapStatuses: SWAP_STATUSES })
);

// ---- Auth + profile
router.post('/auth/register', auth.register);
router.post('/auth/login', auth.login);
router.get('/users/me', protect, auth.getMe);
router.put('/users/me', protect, auth.updateMe);

// ---- Listings (note: /mine must be declared before /:id)
router.get('/listings', listings.getListings);
router.post('/listings', protect, uploadImages, listings.createListing);
router.get('/listings/mine', protect, listings.getMyListings);
router.get('/listings/:id', optionalAuth, listings.getListing);
router.put('/listings/:id', protect, uploadImages, listings.updateListing);
router.delete('/listings/:id', protect, listings.deleteListing);

// ---- Swaps
router.post('/swaps', protect, swaps.createSwap);
router.get('/swaps/incoming', protect, swaps.getIncoming);
router.get('/swaps/outgoing', protect, swaps.getOutgoing);
router.get('/swaps/:id', protect, swaps.getSwap);
router.put('/swaps/:id/accept', protect, swaps.acceptSwap);
router.put('/swaps/:id/reject', protect, swaps.rejectSwap);
router.put('/swaps/:id/confirm', protect, swaps.confirmSwap);
router.put('/swaps/:id/dispute', protect, swaps.disputeSwap);
router.get('/swaps/:id/messages', protect, swaps.getMessages);
router.post('/swaps/:id/messages', protect, swaps.postMessage);

// ---- Swap value calculator
router.get('/swap-value', value.getSwapValue);
router.get('/swap-value/config', value.getSwapValueConfig);

// ---- Admin (JWT + admin role)
router.get('/admin/users', protect, requireAdmin, admin.listUsers);
router.get('/admin/listings', protect, requireAdmin, admin.listListings);
router.delete('/admin/listings/:id', protect, requireAdmin, admin.removeListing);
router.get('/admin/swaps', protect, requireAdmin, admin.listSwaps);
router.put('/admin/swaps/:id/resolve', protect, requireAdmin, admin.resolveDispute);
router.get('/admin/analytics', protect, requireAdmin, admin.analytics);

export default router;
