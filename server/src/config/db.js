import mongoose from 'mongoose';
import { env } from './env.js';

/** Connect Mongoose to MONGO_URI. Throws (and the caller exits) if the DB is unreachable. */
export async function connectDB(uri = env.MONGO_URI) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  console.log(`[db] Connected to MongoDB (${mongoose.connection.name})`);
  return mongoose.connection;
}
