import env from '../src/config/env.js';
import WebhookEvent from '../src/models/WebhookEvent.js';
import {
  clearDatabase,
  createAuthedAgent,
  createEndpoint,
  sendWebhook,
  setupDatabase,
  teardownDatabase,
  validPayment,
  waitForProcessing,
} from './helpers/testUtils.js';

beforeAll(setupDatabase);
afterEach(clearDatabase);
afterAll(teardownDatabase);

async function failedEvent({ failureMode = 'first_attempt', payload = validPayment } = {}) {
  const { agent } = await createAuthedAgent();
  const { endpoint } = await createEndpoint(agent, { simulation: { failureMode } });
  const res = await sendWebhook(endpoint.id, payload);
  const event = await waitForProcessing(res.body.data.eventId);
  expect(event.status).toBe('failed');
  return { agent, endpoint, event };
}

describe('Event replay', () => {
  test('replays a failed event successfully and keeps both attempts', async () => {
    const { agent, event } = await failedEvent({ failureMode: 'first_attempt' });

    const res = await agent.post(`/api/events/${event.eventId}/replay`);

    expect(res.status).toBe(200);
    const replayed = res.body.data.event;
    expect(replayed.status).toBe('success');
    expect(replayed.attemptCount).toBe(2);
    expect(replayed.attempts.map((a) => [a.type, a.status])).toEqual([
      ['initial', 'failed'],
      ['replay', 'success'],
    ]);
    // The original error is preserved in the history, not overwritten.
    expect(replayed.attempts[0].errorMessage).toMatch(/first attempt/);
    expect(replayed.errorMessage).toBeNull();
  });

  test('records a failed replay without losing earlier attempts', async () => {
    const { agent, event } = await failedEvent({ failureMode: 'always' });

    const res = await agent.post(`/api/events/${event.eventId}/replay`).expect(200);

    expect(res.body.data.event.status).toBe('failed');
    expect(res.body.data.event.attempts).toHaveLength(2);
    expect(res.body.data.event.attempts.every((a) => a.status === 'failed')).toBe(true);
  });

  test('a payload validation failure fails again on replay (same bad data)', async () => {
    const { agent, event } = await failedEvent({
      failureMode: 'none',
      payload: { event: 'payment.success', paymentId: 'pay_1', currency: 'INR' },
    });
    const res = await agent.post(`/api/events/${event.eventId}/replay`).expect(200);
    expect(res.body.data.event.status).toBe('failed');
    expect(res.body.data.event.responseStatus).toBe(422);
  });

  test('does not modify the original payload or headers', async () => {
    const { agent, event } = await failedEvent();
    const before = await WebhookEvent.findById(event._id).lean();

    await agent.post(`/api/events/${event.eventId}/replay`).expect(200);

    const after = await WebhookEvent.findById(event._id).lean();
    expect(after.payload).toEqual(before.payload);
    expect(after.headers).toEqual(before.headers);
    expect(after.receivedAt).toEqual(before.receivedAt);
  });

  test('exposes the history via GET /events/:id/attempts', async () => {
    const { agent, event } = await failedEvent();
    await agent.post(`/api/events/${event.eventId}/replay`).expect(200);

    const res = await agent.get(`/api/events/${event.eventId}/attempts`).expect(200);
    expect(res.body.data.attempts.map((a) => a.attemptNumber)).toEqual([1, 2]);
  });

  test('refuses to replay an event that already succeeded (409)', async () => {
    const { agent, event } = await failedEvent();
    await agent.post(`/api/events/${event.eventId}/replay`).expect(200);

    const res = await agent.post(`/api/events/${event.eventId}/replay`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NOT_REPLAYABLE');
  });

  test('two simultaneous replays: only one runs (atomic claim)', async () => {
    const { agent, event } = await failedEvent({ failureMode: 'always' });

    // Give processing real duration so the second request arrives mid-processing.
    env.SIMULATED_LATENCY_MS = 200;
    let results;
    try {
      results = await Promise.all([
        agent.post(`/api/events/${event.eventId}/replay`),
        agent.post(`/api/events/${event.eventId}/replay`),
      ]);
    } finally {
      env.SIMULATED_LATENCY_MS = 0;
    }
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([200, 409]);

    const stored = await WebhookEvent.findById(event._id).lean();
    expect(stored.attemptCount).toBe(2); // not 3
  });

  test('stops replaying once the attempt limit is reached', async () => {
    // MAX_ATTEMPTS_PER_EVENT is 4 in tests: 1 initial + 3 replays.
    const { agent, event } = await failedEvent({ failureMode: 'always' });
    for (let i = 0; i < 3; i += 1) {
      await agent.post(`/api/events/${event.eventId}/replay`).expect(200);
    }
    const res = await agent.post(`/api/events/${event.eventId}/replay`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('MAX_ATTEMPTS_REACHED');
  });

  test("cannot replay another user's event (404)", async () => {
    const { event } = await failedEvent();
    const { agent: otherAgent } = await createAuthedAgent();
    await otherAgent.post(`/api/events/${event.eventId}/replay`).expect(404);
  });
});
