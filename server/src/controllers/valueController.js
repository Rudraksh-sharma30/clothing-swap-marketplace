import { Listing } from '../models/Listing.js';
import { ApiError, sendSuccess } from '../utils/ApiError.js';
import { assertObjectId } from '../utils/validators.js';
import { compareListings, swapValueConfig, valueOf } from '../utils/swapValue.js';

const summary = (l) => ({
  _id: l._id,
  title: l.title,
  clothingType: l.clothingType,
  brand: l.brand,
  condition: l.condition,
  image: l.images?.[0] || null,
  value: l.estimatedSwapValue,
  breakdown: valueOf(l).breakdown,
});

/**
 * GET /api/swap-value?offeredId=X&requestedId=Y
 * → { offered, requested, offeredValue, requestedValue, difference, differencePercent, verdict, detail }
 */
export async function getSwapValue(req, res) {
  const { offeredId, requestedId } = req.query;
  if (!offeredId || !requestedId) throw ApiError.badRequest('Both offeredId and requestedId query parameters are required.');
  assertObjectId(String(offeredId), 'offeredId');
  assertObjectId(String(requestedId), 'requestedId');

  const [offered, requested] = await Promise.all([Listing.findById(offeredId), Listing.findById(requestedId)]);
  if (!offered || offered.status === 'Removed') throw ApiError.notFound('Offered item not found.');
  if (!requested || requested.status === 'Removed') throw ApiError.notFound('Requested item not found.');

  sendSuccess(res, {
    offered: summary(offered),
    requested: summary(requested),
    ...compareListings(offered, requested),
  });
}

/** GET /api/swap-value/config — the calculator config (from the seed JSON) for client-side previews. */
export function getSwapValueConfig(_req, res) {
  sendSuccess(res, { config: swapValueConfig });
}
