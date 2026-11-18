/** Server entry point: connect to MongoDB, start HTTP + Socket.io. */
import http from 'node:http';
import { env, isCloudinaryConfigured } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
import { initSocket } from './socket/index.js';

async function start() {
  try {
    await connectDB();
  } catch (err) {
    console.error(`[db] Could not connect to MongoDB at ${env.MONGO_URI}: ${err.message}`);
    console.error('[db] Start MongoDB (or run `npm run db:local` in /server) and try again.');
    process.exit(1);
  }

  const server = http.createServer(createApp());
  initSocket(server);

  server.listen(env.PORT, () => {
    console.log(`[server] API + Socket.io listening on http://localhost:${env.PORT}`);
    console.log(`[server] CORS origins: ${env.CLIENT_ORIGINS.join(', ')}`);
    if (!isCloudinaryConfigured()) {
      console.warn('[server] CLOUDINARY_* not set - creating listings with new images will fail with 503 until configured.');
    }
  });

  const shutdown = () => server.close(() => process.exit(0));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();
