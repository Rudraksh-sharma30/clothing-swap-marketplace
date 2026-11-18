/**
 * Dev helper: runs a REAL MongoDB server locally without installing MongoDB.
 *
 * Uses mongodb-memory-server only as a downloader/launcher for the official `mongod`
 * binary (cached in ~/.cache/mongodb-binaries). Data is persisted to server/.mongo-data
 * using the WiredTiger engine, so it survives restarts.
 *
 *   npm run db:local          → mongodb://127.0.0.1:27017
 *   LOCAL_MONGO_PORT=27018 npm run db:local
 *
 * Not needed if you already have MongoDB / Atlas — just point MONGO_URI at it.
 */
import { MongoMemoryServer } from 'mongodb-memory-server';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.resolve(__dirname, '../.mongo-data');
const port = Number(process.env.LOCAL_MONGO_PORT) || 27017;

mkdirSync(dbPath, { recursive: true });

console.log('[local-mongo] Starting mongod (first run downloads the binary, ~100 MB)...');
const mongod = await MongoMemoryServer.create({
  instance: { port, ip: '127.0.0.1', dbPath, storageEngine: 'wiredTiger' },
});
console.log(`[local-mongo] MongoDB ready at mongodb://127.0.0.1:${port} (data: ${dbPath})`);
console.log('[local-mongo] Press Ctrl+C to stop.');

const stop = async () => {
  // doCleanup:false keeps the data directory between runs.
  await mongod.stop({ doCleanup: false });
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
