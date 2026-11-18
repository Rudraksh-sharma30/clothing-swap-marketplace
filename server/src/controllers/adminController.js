import { User } from '../models/User.js';
import { Listing } from '../models/Listing.js';
import { SwapRequest } from '../models/SwapRequest.js';
import { ApiError, sendSuccess } from '../utils/ApiError.js';
import { LISTING_STATUSES, SWAP_STATUSES } from '../utils/constants.js';
import { assertObjectId } from '../utils/validators.js';
import { SWAP_POPULATE, rejectOpenSwapsForListings } from '../services/swapService.js';
import { withComparison } from './swapController.js';
import { emitToSwapRoom } from '../socket/index.js';

/** GET /api/admin/users — every user with their listing counts. */
export async function listUsers(_req, res) {
  const [users, counts] = await Promise.all([
    User.find().sort({ createdAt: -1 }),
    Listing.aggregate([{ $group: { _id: { owner: '$owner', status: '$status' }, n: { $sum: 1 } } }]),
  ]);
  const byOwner = {};
  for (const c of counts) {
    const k = String(c._id.owner);
    byOwner[k] ??= { total: 0, Available: 0, Swapped: 0, Removed: 0 };
    byOwner[k][c._id.status] = c.n;
    byOwner[k].total += c.n;
  }
  const items = users.map((u) => ({
    ...u.toJSON(),
    listingCounts: byOwner[String(u._id)] || { total: 0, Available: 0, Swapped: 0, Removed: 0 },
  }));
  sendSuccess(res, { items });
}

/** GET /api/admin/listings?status= — all listings, any status. */
export async function listListings(req, res) {
  const filter = {};
  if (req.query.status) {
    if (!LISTING_STATUSES.includes(req.query.status)) throw ApiError.badRequest('Invalid status filter.');
    filter.status = req.query.status;
  }
  const items = await Listing.find(filter).sort({ createdAt: -1 }).populate('owner', 'name email city');
  sendSuccess(res, { items });
}

/** DELETE /api/admin/listings/:id — moderation removal (soft delete) + close open swaps. */
export async function removeListing(req, res) {
  assertObjectId(req.params.id, 'listing id');
  const listing = await Listing.findById(req.params.id);
  if (!listing) throw ApiError.notFound('Listing not found.');
  if (listing.status === 'Removed') throw ApiError.badRequest('Listing is already removed.');
  if (listing.status === 'Swapped') throw ApiError.badRequest('Swapped listings are part of completed swap history and cannot be removed.');
  listing.status = 'Removed';
  await listing.save();
  const closed = await rejectOpenSwapsForListings([listing._id], 'Auto-rejected: the listing was removed by a moderator.');
  sendSuccess(res, { listing, closedSwapRequests: closed }, 'Listing removed by admin.');
}

/** GET /api/admin/swaps?status=&disputed=1 — monitor swap requests. */
export async function listSwaps(req, res) {
  const filter = {};
  if (req.query.status) {
    if (!SWAP_STATUSES.includes(req.query.status)) throw ApiError.badRequest('Invalid status filter.');
    filter.status = req.query.status;
  }
  if (req.query.disputed === '1') filter['dispute.raised'] = true;
  const swaps = await SwapRequest.find(filter).sort({ updatedAt: -1 }).populate(SWAP_POPULATE).populate('dispute.raisedBy', 'name');
  sendSuccess(res, { items: swaps.map(withComparison) });
}

/**
 * PUT /api/admin/swaps/:id/resolve { action: "dismiss" | "cancel", resolution }
 *  - dismiss: close the dispute, swap unchanged
 *  - cancel:  close the dispute and reject the swap (only if it is not Completed)
 */
export async function resolveDispute(req, res) {
  assertObjectId(req.params.id, 'swap id');
  const { action, resolution } = req.body || {};
  if (!['dismiss', 'cancel'].includes(action)) throw ApiError.badRequest('action must be "dismiss" or "cancel".');
  const text = String(resolution || '').trim();
  if (text.length < 5) throw ApiError.badRequest('Please write a short resolution note (at least 5 characters).', { resolution: 'At least 5 characters.' });

  const swap = await SwapRequest.findById(req.params.id);
  if (!swap) throw ApiError.notFound('Swap request not found.');
  if (!swap.dispute?.raised || swap.dispute.resolved) throw ApiError.badRequest('This swap has no open dispute.');

  if (action === 'cancel') {
    if (swap.status === 'Completed') throw ApiError.badRequest('A completed swap cannot be cancelled; use "dismiss" with a resolution note.');
    swap.status = 'Rejected';
    swap.notes = `Cancelled by admin: ${text}`;
    swap.confirmedBy = [];
  }
  swap.dispute.resolved = true;
  swap.dispute.resolution = text.slice(0, 500);
  swap.dispute.resolvedAt = new Date();
  await swap.save();
  emitToSwapRoom(swap._id, 'swap_updated', { swapId: String(swap._id), status: swap.status });

  const full = await SwapRequest.findById(swap._id).populate(SWAP_POPULATE).populate('dispute.raisedBy', 'name');
  sendSuccess(res, { swap: withComparison(full) }, 'Dispute resolved.');
}

/** GET /api/admin/analytics — headline counts + breakdowns for charts. */
export async function analytics(_req, res) {
  const group = (Model, field, match = {}) =>
    Model.aggregate([{ $match: match }, { $group: { _id: `$${field}`, count: { $sum: 1 } } }, { $sort: { count: -1 } }]);

  const since = new Date(Date.now() - 13 * 24 * 60 * 60 * 1000);
  since.setUTCHours(0, 0, 0, 0); // $dateToString buckets in UTC, so the window is UTC too

  const [users, admins, listingsByStatus, swapsByStatus, byType, byCity, openDisputes, recentSwaps] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: 'admin' }),
    group(Listing, 'status'),
    group(SwapRequest, 'status'),
    group(Listing, 'clothingType', { status: 'Available' }),
    group(Listing, 'city', { status: 'Available' }),
    SwapRequest.countDocuments({ 'dispute.raised': true, 'dispute.resolved': false }),
    SwapRequest.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
    ]),
  ]);

  const toMap = (rows, keys) => Object.fromEntries(keys.map((k) => [k, rows.find((r) => r._id === k)?.count || 0]));
  const listingStatus = toMap(listingsByStatus, LISTING_STATUSES);
  const swapStatus = toMap(swapsByStatus, SWAP_STATUSES);

  // Fill the last 14 days so the chart has no gaps.
  const daily = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(since.getTime() + i * 86400000);
    const key = d.toISOString().slice(0, 10);
    daily.push({ date: key, count: recentSwaps.find((r) => r._id === key)?.count || 0 });
  }

  sendSuccess(res, {
    totals: {
      users,
      admins,
      listings: Object.values(listingStatus).reduce((a, b) => a + b, 0),
      availableListings: listingStatus.Available,
      swapRequests: Object.values(swapStatus).reduce((a, b) => a + b, 0),
      completedSwaps: swapStatus.Completed,
      openDisputes,
    },
    listingsByStatus: listingStatus,
    swapsByStatus: swapStatus,
    listingsByType: byType.map((r) => ({ label: r._id, count: r.count })),
    listingsByCity: byCity.map((r) => ({ label: r._id, count: r.count })),
    swapRequestsLast14Days: daily,
  });
}
