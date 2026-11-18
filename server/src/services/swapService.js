/**
 * Swap-related business logic shared by REST controllers, the admin API and Socket.io.
 */
import { SwapRequest } from '../models/SwapRequest.js';
import { Message } from '../models/Message.js';
import { ApiError } from '../utils/ApiError.js';
import { CHAT_SWAP_STATUSES, OPEN_SWAP_STATUSES } from '../utils/constants.js';
import { validateMessageText } from '../utils/validators.js';
import { emitToSwapRoom } from '../socket/index.js';

/** Population spec reused by every swap response. */
export const SWAP_POPULATE = [
  { path: 'fromUser', select: 'name city area swapHistoryCount' },
  { path: 'toUser', select: 'name city area swapHistoryCount' },
  { path: 'offeredItem', select: 'title images estimatedSwapValue clothingType brand condition size status owner city area' },
  { path: 'requestedItem', select: 'title images estimatedSwapValue clothingType brand condition size status owner city area' },
];

export const isParticipant = (swap, userId) =>
  [swap.fromUser?._id ?? swap.fromUser, swap.toUser?._id ?? swap.toUser].some((id) => String(id) === String(userId));

/** Load a swap and ensure the user is a participant (admins may read any swap). */
export async function loadSwapForUser(swapId, user, { allowAdmin = true } = {}) {
  const swap = await SwapRequest.findById(swapId);
  if (!swap) throw ApiError.notFound('Swap request not found.');
  const admin = allowAdmin && user.role === 'admin';
  if (!admin && !isParticipant(swap, user._id)) {
    throw ApiError.forbidden('You are not part of this swap request.');
  }
  return swap;
}

/**
 * Reject every still-open swap request that involves any of the given listings
 * (used when a listing is swapped elsewhere, removed by its owner, or removed by an admin).
 */
export async function rejectOpenSwapsForListings(listingIds, reason, { excludeSwapId } = {}) {
  const filter = {
    status: { $in: OPEN_SWAP_STATUSES },
    $or: [{ offeredItem: { $in: listingIds } }, { requestedItem: { $in: listingIds } }],
  };
  if (excludeSwapId) filter._id = { $ne: excludeSwapId };
  const affected = await SwapRequest.find(filter).select('_id');
  if (!affected.length) return 0;
  await SwapRequest.updateMany(
    { _id: { $in: affected.map((s) => s._id) } },
    { $set: { status: 'Rejected', notes: reason } }
  );
  for (const s of affected) emitToSwapRoom(s._id, 'swap_updated', { swapId: String(s._id), status: 'Rejected' });
  return affected.length;
}

/**
 * Persist a chat message and broadcast it to the swap's room.
 * Used by both POST /api/swaps/:id/messages and the `send_message` socket event,
 * so messages are identical regardless of transport.
 */
export async function createMessage(swapId, user, rawText) {
  const text = validateMessageText(rawText);
  const swap = await loadSwapForUser(swapId, user, { allowAdmin: false });
  if (!CHAT_SWAP_STATUSES.includes(swap.status)) {
    throw ApiError.badRequest(
      swap.status === 'Pending'
        ? 'Chat opens once the swap request has been accepted.'
        : `This swap is ${swap.status.toLowerCase()}; the chat is closed.`
    );
  }
  // First message after acceptance moves the swap into the Negotiating stage.
  if (swap.status === 'Accepted') {
    swap.status = 'Negotiating';
    await swap.save();
    emitToSwapRoom(swap._id, 'swap_updated', { swapId: String(swap._id), status: swap.status });
  }
  const msg = await Message.create({ swapRequest: swap._id, sender: user._id, text });
  await msg.populate('sender', 'name');
  const payload = msg.toJSON();
  emitToSwapRoom(swap._id, 'receive_message', payload);
  return payload;
}
