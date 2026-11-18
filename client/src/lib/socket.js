/** Socket.io client factory. The JWT is sent in the handshake `auth` payload (never in the URL). */
import { io } from 'socket.io-client';
import { tokenStore } from '../api/client.js';

/**
 * Created with autoConnect:false — call `socket.connect()` yourself. Pages defer that call
 * by a tick so React StrictMode's mount→unmount→mount in development doesn't open and
 * immediately abort a WebSocket (which the browser reports as a console warning).
 */
export function createSocket() {
  return io(import.meta.env.VITE_API_URL || undefined, {
    auth: { token: tokenStore.get() },
    transports: ['websocket', 'polling'],
    reconnectionAttempts: 10,
    autoConnect: false,
  });
}

/** Promise wrapper around emit-with-ack (rejects after `ms`). */
export function emitWithAck(socket, event, payload, ms = 8000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('The server did not respond. Please try again.')), ms);
    socket.emit(event, payload, (res) => {
      clearTimeout(t);
      if (res?.success) resolve(res.data);
      else reject(new Error(res?.message || 'Request failed.'));
    });
  });
}
