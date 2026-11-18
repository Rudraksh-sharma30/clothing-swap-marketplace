import { SwapRequest } from '../models/SwapRequest.js';
import { Listing } from '../models/Listing.js';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import { ApiError, sendSuccess } from '../utils/ApiError.js';
import { CHAT_SWAP_STATUSES, OPEN_SWAP_STATUSES } from '../utils/constants.js';
import { assertObjectId } from '../utils/validators.js';
import { compareListings } from '../utils/swapValue.js';
import {
  SWAP_POPULATE,
  createMessage,
  loadSwapForUser,
  rejectOpenSwapsForListings,
} from '../services/swapService.js';
import { emitToSwapRoom } from '../socket/index.js';

/** Attach the live value comparison to a populated swap document. */
export function withComparison(swap) {
  const json = swap.toJSON();
  if (swap.offeredItem?.estimatedSwapValue !== undefined && swap.requestedItem?.estimatedSwapValue !== undefined) {
    json.comparison = compareListings(swap.offeredItem, swap.requestedItem);
  }
  return json;
}

async function populated(id) {
  const swap = await SwapRequest.findById(id).populate(SWAP_POPULATE);
  return withComparison(swap);
}

/** POST /api/swaps { offeredItemId, requestedItemId } */
export async function createSwap(req, res) {
  const { offeredItemId, requestedItemId } = req.body || {};
  if (!offeredItemId) throw ApiError.badRequest('Please choose one of your items to offer.', { offeredItemId: 'Required.' });
  if (!requestedItemId) throw ApiError.badRequest('Requested item is required.', { requestedItemId: 'Required.' });
  assertObjectId(String(offeredItemId), 'offered item id');
  assertObjectId(String(requestedItemId), 'requested item id');

  const [offered, requested] = await Promise.all([Listing.findById(offeredItemId), Listing.findById(requestedItemId)]);
  if (!offered || offered.status === 'Removed') throw ApiError.notFound('The item you offered was not found.');
  if (!requested || requested.status === 'Removed') throw ApiError.notFound('The requested item was not found.');
  if (String(offered.owner) !== String(req.user._id)) throw ApiError.forbidden('You can only offer items you own.');
  if (String(requested.owner) === String(req.user._id)) throw ApiError.badRequest('You cannot request a swap for your own item.');
  if (offered.status !== 'Available') throw ApiError.badRequest('The item you offered is no longer available.');
  if (requested.status !== 'Available') throw ApiError.badRequest('The requested item is no longer available.');

  const duplicate = await SwapRequest.exists({
    fromUser: req.user._id,
    offeredItem: offered._id,
    requestedItem: requested._id,
    status: { $in: OPEN_SWAP_STATUSES },
  });
  if (duplicate) throw ApiError.conflict('You already have an open swap request for this exact pair of items.');

  const swap = await SwapRequest.create({
    fromUser: req.user._id,
    toUser: requested.owner,
    offeredItem: offered._id,
    requestedItem: requested._id,
    status: 'Pending',
  });
  sendSuccess(res, { swap: await populated(swap._id) }, 'Swap request sent.', 201);
}

/** GET /api/swaps/incoming — requests other users sent to me. */
export async function getIncoming(req, res) {
  const swaps = await SwapRequest.find({ toUser: req.user._id }).sort({ updatedAt: -1 }).populate(SWAP_POPULATE);
  sendSuccess(res, { items: swaps.map(withComparison) });
}

/** GET /api/swaps/outgoing — requests I sent. */
export async function getOutgoing(req, res) {
  const swaps = await SwapRequest.find({ fromUser: req.user._id }).sort({ updatedAt: -1 }).populate(SWAP_POPULATE);
  sendSuccess(res, { items: swaps.map(withComparison) });
}

/** GET /api/swaps/:id — one swap (participants or admin). */
export async function getSwap(req, res) {
  assertObjectId(req.params.id, 'swap id');
  await loadSwapForUser(req.params.id, req.user);
  sendSuccess(res, { swap: await populated(req.params.id) });
}

/** PUT /api/swaps/:id/accept — only the receiver, only while Pending. */
export async function acceptSwap(req, res) {
  assertObjectId(req.params.id, 'swap id');
  const swap = await loadSwapForUser(req.params.id, req.user, { allowAdmin: false });
  if (String(swap.toUser) !== String(req.user._id)) throw ApiError.forbidden('Only the owner of the requested item can accept.');
  if (swap.status !== 'Pending') throw ApiError.badRequest(`This request is already ${swap.status.toLowerCase()}.`);

  const items = await Listing.find({ _id: { $in: [swap.offeredItem, swap.requestedItem] }, status: 'Available' }).countDocuments();
  if (items !== 2) throw ApiError.badRequest('One of the items is no longer available, so this request cannot be accepted.');

  swap.status = 'Accepted';
  await swap.save();
  emitToSwapRoom(swap._id, 'swap_updated', { swapId: String(swap._id), status: swap.status });
  sendSuccess(res, { swap: await populated(swap._id) }, 'Swap request accepted. You can now negotiate in chat.');
}

/**
 * PUT /api/swaps/:id/reject
 *  - Pending: the receiver rejects, or the sender withdraws.
 *  - Accepted/Negotiating: either party may call off the negotiation.
 */
export async function rejectSwap(req, res) {
  assertObjectId(req.params.id, 'swap id');
  const swap = await loadSwapForUser(req.params.id, req.user, { allowAdmin: false });
  if (!OPEN_SWAP_STATUSES.includes(swap.status)) throw ApiError.badRequest(`This request is already ${swap.status.toLowerCase()}.`);

  const byReceiver = String(swap.toUser) === String(req.user._id);
  swap.status = 'Rejected';
  swap.notes = byReceiver ? `Rejected by ${req.user.name}.` : `Withdrawn by ${req.user.name}.`;
  swap.confirmedBy = [];
  await swap.save();
  emitToSwapRoom(swap._id, 'swap_updated', { swapId: String(swap._id), status: swap.status });
  sendSuccess(res, { swap: await populated(swap._id) }, byReceiver ? 'Swap request rejected.' : 'Swap request withdrawn.');
}

/**
 * PUT /api/swaps/:id/confirm — "Confirm Swap Agreement".
 * Each party confirms once; when BOTH have confirmed the swap becomes Completed,
 * both listings become Swapped, both users' swapHistoryCount increments and every
 * other open request involving either listing is auto-rejected.
 */
export async function confirmSwap(req, res) {
  assertObjectId(req.params.id, 'swap id');
  const existing = await loadSwapForUser(req.params.id, req.user, { allowAdmin: false });
  if (!CHAT_SWAP_STATUSES.includes(existing.status)) {
    throw ApiError.badRequest(
      existing.status === 'Pending' ? 'The request must be accepted before it can be confirmed.' : `This swap is already ${existing.status.toLowerCase()}.`
    );
  }

  // Atomic add — safe if both users click at the same moment.
  let swap = await SwapRequest.findOneAndUpdate(
    { _id: existing._id, status: { $in: CHAT_SWAP_STATUSES } },
    { $addToSet: { confirmedBy: req.user._id } },
    { new: true }
  );
  if (!swap) throw ApiError.conflict('This swap changed state; please refresh.');

  const bothConfirmed = [swap.fromUser, swap.toUser].every((u) => swap.confirmedBy.some((c) => String(c) === String(u)));

  if (!bothConfirmed) {
    emitToSwapRoom(swap._id, 'swap_updated', {
      swapId: String(swap._id),
      status: swap.status,
      confirmedBy: swap.confirmedBy.map(String),
    });
    return sendSuccess(res, { swap: await populated(swap._id) }, 'You confirmed the agreement. Waiting for the other person to confirm.');
  }

  // Both confirmed → make sure both items are still available, then finalise.
  const itemIds = [swap.offeredItem, swap.requestedItem];
  const available = await Listing.countDocuments({ _id: { $in: itemIds }, status: 'Available' });
  if (available !== 2) {
    await SwapRequest.updateOne({ _id: swap._id }, { status: 'Rejected', notes: 'Auto-rejected: an item was no longer available at confirmation.' });
    emitToSwapRoom(swap._id, 'swap_updated', { swapId: String(swap._id), status: 'Rejected' });
    throw ApiError.conflict('One of the items is no longer available, so the swap could not be completed.');
  }

  // Only one concurrent request can flip the status to Completed.
  swap = await SwapRequest.findOneAndUpdate(
    { _id: swap._id, status: { $in: CHAT_SWAP_STATUSES } },
    { status: 'Completed', completedAt: new Date() },
    { new: true }
  );
  if (swap) {
    await Listing.updateMany({ _id: { $in: itemIds } }, { status: 'Swapped' });
    await User.updateMany({ _id: { $in: [swap.fromUser, swap.toUser] } }, { $inc: { swapHistoryCount: 1 } });
    await rejectOpenSwapsForListings(itemIds, 'Auto-rejected: one of the items was swapped in another deal.', { excludeSwapId: swap._id });
    emitToSwapRoom(swap._id, 'swap_updated', {
      swapId: String(swap._id),
      status: 'Completed',
      confirmedBy: swap.confirmedBy.map(String),
    });
  }
  sendSuccess(res, { swap: await populated(existing._id) }, 'Swap completed! Both listings are now marked as Swapped.');
}

/** PUT /api/swaps/:id/dispute { reason } — flag a swap for admin review. */
export async function disputeSwap(req, res) {
  assertObjectId(req.params.id, 'swap id');
  const swap = await loadSwapForUser(req.params.id, req.user, { allowAdmin: false });
  const reason = String(req.body?.reason || '').trim();
  if (reason.length < 10) throw ApiError.badRequest('Please describe the problem (at least 10 characters).', { reason: 'At least 10 characters.' });
  if (reason.length > 500) throw ApiError.badRequest('Reason must be at most 500 characters.', { reason: 'At most 500 characters.' });
  if (swap.status === 'Rejected') throw ApiError.badRequest('A rejected request cannot be disputed.');
  if (swap.dispute?.raised && !swap.dispute.resolved) throw ApiError.conflict('A dispute is already open for this swap.');

  swap.dispute = { raised: true, raisedBy: req.user._id, reason, raisedAt: new Date(), resolved: false, resolution: '' };
  await swap.save();
  sendSuccess(res, { swap: await populated(swap._id) }, 'Dispute raised. An admin will review it.');
}

/** GET /api/swaps/:id/messages — chat history (participants or admin). */
export async function getMessages(req, res) {
  assertObjectId(req.params.id, 'swap id');
  await loadSwapForUser(req.params.id, req.user);
  const messages = await Message.find({ swapRequest: req.params.id }).sort({ timestamp: 1 }).populate('sender', 'name');
  sendSuccess(res, { items: messages });
}

/** POST /api/swaps/:id/messages { text } — REST fallback for sending; also broadcast over Socket.io. */
export async function postMessage(req, res) {
  assertObjectId(req.params.id, 'swap id');
  const message = await createMessage(req.params.id, req.user, req.body?.text);
  sendSuccess(res, { message }, 'Message sent.', 201);
}
