import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import WebhookEvent from '../../src/models/WebhookEvent.js';

/*
 * Each test file gets its own throwaway in-memory MongoDB, so tests never
 * touch a real database and can run anywhere (CI, a reviewer's laptop).
 * Set MONGODB_TEST_URI to use an existing server instead.
 */
let memoryServer;

export async function setupDatabase() {
  let uri = process.env.MONGODB_TEST_URI;
  if (!uri) {
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
  }
  await mongoose.connect(uri, { dbName: `hooktrace_test_${process.pid}_${Date.now()}` });
  await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));
}

export async function teardownDatabase() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
}

export async function clearDatabase() {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
}

export const app = createApp();

let userCounter = 0;

/** Registers a fresh user and returns a Supertest agent that keeps its auth cookie. */
export async function createAuthedAgent(overrides = {}) {
  userCounter += 1;
  const agent = request.agent(app);
  const credentials = {
    name: 'Test User',
    email: `user${userCounter}_${Date.now()}@test.dev`,
    password: 'Passw0rd!',
    ...overrides,
  };
  const res = await agent.post('/api/auth/register').send(credentials);
  if (res.status !== 201) throw new Error(`register failed: ${JSON.stringify(res.body)}`);
  return { agent, user: res.body.data.user, credentials };
}

export async function createEndpoint(agent, body = {}) {
  const res = await agent.post('/api/endpoints').send({ name: 'Test Endpoint', ...body });
  if (res.status !== 201) throw new Error(`create endpoint failed: ${JSON.stringify(res.body)}`);
  return res.body.data;
}

/** Sends a webhook the way a third-party service would (no auth cookie). */
export function sendWebhook(endpointId, payload, headers = {}) {
  const req = request(app).post(`/api/webhooks/${endpointId}`).set('Content-Type', 'application/json');
  for (const [key, value] of Object.entries(headers)) req.set(key, value);
  return req.send(typeof payload === 'string' ? payload : JSON.stringify(payload));
}

/** Processing runs in the background after the 202, so tests wait for it to finish. */
export async function waitForProcessing(eventId, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const event = await WebhookEvent.findOne({ eventId }).lean();
    if (event && !['pending', 'processing'].includes(event.status)) return event;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`Event ${eventId} was not processed within ${timeoutMs}ms`);
}

export const validPayment = {
  event: 'payment.success',
  paymentId: 'pay_123',
  amount: 2000,
  currency: 'INR',
};
