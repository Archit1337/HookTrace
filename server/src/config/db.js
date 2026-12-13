import mongoose from 'mongoose';
import env from './env.js';

/**
 * Opens the single shared Mongoose connection used by the whole app.
 * Mongoose buffers model calls until the connection is ready, but we
 * await it at startup so the server never accepts traffic without a DB.
 */
export async function connectDatabase(uri = env.MONGODB_URI) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  if (!env.isTest) {
    console.log(`[db] connected to ${mongoose.connection.host}/${mongoose.connection.name}`);
  }
  return mongoose.connection;
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}
