/**
 * Socket.io: one room per swap request ("swap:<id>").
 *
 * Client → server events
 *   join_room    { swapId }          (ack: { success, message })
 *   leave_room   { swapId }
 *   send_message { swapId, text }    (ack: { success, message, data })
 * Server → client events
 *   receive_message  <Message>       (broadcast to the room, including the sender)
 *   swap_updated     { swapId, status, confirmedBy? }
 *
 * Every connection must present a valid JWT in `handshake.auth.token`.
 */
import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { userFromToken } from '../middleware/auth.js';
import { isObjectId } from '../utils/validators.js';

let io = null;

export const roomName = (swapId) => `swap:${swapId}`;

/** Emit to a swap room. Safe to call before the server is attached (e.g. in the seed script). */
export function emitToSwapRoom(swapId, event, payload) {
  if (io) io.to(roomName(swapId)).emit(event, payload);
}

/** Wrap an async handler so errors become `{ success:false, message }` acks instead of crashes. */
const handle = (fn) => async (payload, ack) => {
  const reply = typeof ack === 'function' ? ack : () => {};
  try {
    reply({ success: true, message: 'OK', data: (await fn(payload || {})) ?? null });
  } catch (err) {
    reply({ success: false, message: err.statusCode ? err.message : 'Something went wrong.', data: null });
    if (!err.statusCode) console.error('[socket]', err);
  }
};

export function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: env.CLIENT_ORIGINS, credentials: true },
  });

  // Authenticate the handshake.
  io.use(async (socket, next) => {
    try {
      socket.user = await userFromToken(socket.handshake.auth?.token);
      next();
    } catch (err) {
      next(new Error(err.message || 'Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    // Lazy import avoids a circular import at module-evaluation time (service → socket → service).
    const service = import('../services/swapService.js');

    socket.on(
      'join_room',
      handle(async ({ swapId }) => {
        if (!isObjectId(swapId)) throw Object.assign(new Error('Invalid swap id.'), { statusCode: 400 });
        const { loadSwapForUser } = await service;
        await loadSwapForUser(swapId, socket.user); // participants (or admins) only
        await socket.join(roomName(swapId));
        return { room: roomName(swapId) };
      })
    );

    socket.on('leave_room', ({ swapId } = {}) => {
      if (isObjectId(swapId)) socket.leave(roomName(swapId));
    });

    socket.on(
      'send_message',
      handle(async ({ swapId, text }) => {
        if (!isObjectId(swapId)) throw Object.assign(new Error('Invalid swap id.'), { statusCode: 400 });
        const { createMessage } = await service;
        // createMessage persists + broadcasts `receive_message` to the room.
        return createMessage(swapId, socket.user, text);
      })
    );
  });

  return io;
}
