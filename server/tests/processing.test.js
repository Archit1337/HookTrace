import env from '../src/config/env.js';
import WebhookEvent from '../src/models/WebhookEvent.js';
import {
  ProcessingTimeoutError,
  recoverStuckEvents,
  startRecoverySweep,
  withTimeout,
} from '../src/services/processing.service.js';
import { processWebhook } from '../src/services/processor.service.js';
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

describe('Simulated processor (unit)', () => {
  const endpoint = { simulation: { failureMode: 'none' } };
  const run = (event, ep = endpoint, attempt = 1, random = () => 0.5) =>
    processWebhook(event, ep, attempt, { latencyMs: 0, random });

  test('succeeds for a valid payment.success payload', async () => {
    const result = await run({ eventType: 'payment.success', payload: validPayment, headers: {} });
    expect(result.status).toBe('success');
    expect(result.responseStatus).toBe(200);
    expect(result.responseBody.orderStatus).toBe('confirmed');
  });

  test('fails with 422 and lists every validation problem', async () => {
    const result = await run({ eventType: 'payment.success', payload: { paymentId: '' }, headers: {} });
    expect(result.status).toBe('failed');
    expect(result.responseStatus).toBe(422);
    expect(result.responseBody.validationErrors).toHaveLength(3);
    expect(result.errorMessage).toMatch(/amount must be a positive number/);
  });

  test('accepts unknown event types without a handler', async () => {
    const result = await run({ eventType: 'invoice.paid', payload: {}, headers: {} });
    expect(result.status).toBe('success');
    expect(result.responseBody.handled).toBe(false);
  });

  test.each([
    ['always', 1, 'failed'],
    ['always', 2, 'failed'],
    ['first_attempt', 1, 'failed'],
    ['first_attempt', 2, 'success'],
    ['none', 1, 'success'],
  ])('failure mode "%s" on attempt %i -> %s', async (failureMode, attempt, expected) => {
    const result = await run(
      { eventType: 'payment.success', payload: validPayment, headers: {} },
      { simulation: { failureMode } },
      attempt,
    );
    expect(result.status).toBe(expected);
  });

  test('random mode uses the configured failure rate', async () => {
    const ep = { simulation: { failureMode: 'random', failureRate: 0.3 } };
    const event = { eventType: 'payment.success', payload: validPayment, headers: {} };
    expect((await run(event, ep, 1, () => 0.1)).status).toBe('failed');
    expect((await run(event, ep, 1, () => 0.9)).status).toBe('success');
  });

  test('X-HookTrace-Simulate header forces failures', async () => {
    const event = (directive) => ({
      eventType: 'payment.success',
      payload: validPayment,
      headers: { 'x-hooktrace-simulate': directive },
    });
    expect((await run(event('fail'), endpoint, 3)).status).toBe('failed');
    expect((await run(event('fail-once'), endpoint, 1)).status).toBe('failed');
    expect((await run(event('fail-once'), endpoint, 2)).status).toBe('success');
  });
});

describe('Processing after ingestion (integration)', () => {
  beforeAll(setupDatabase);
  afterEach(clearDatabase);
  afterAll(teardownDatabase);

  test('processes a successful event and stores response information', async () => {
    const { agent } = await createAuthedAgent();
    const { endpoint } = await createEndpoint(agent);
    const res = await sendWebhook(endpoint.id, validPayment);

    const event = await waitForProcessing(res.body.data.eventId);
    expect(event.status).toBe('success');
    expect(event.responseStatus).toBe(200);
    expect(event.responseBody.message).toMatch(/pay_123/);
    expect(event.errorMessage).toBeNull();
    expect(event.processedAt).toBeInstanceOf(Date);
    expect(event.attempts).toHaveLength(1);
    expect(event.attempts[0]).toMatchObject({ attemptNumber: 1, type: 'initial', status: 'success' });
  });

  test('processes a failed event and stores the error', async () => {
    const { agent } = await createAuthedAgent();
    const { endpoint } = await createEndpoint(agent, { simulation: { failureMode: 'always' } });
    const res = await sendWebhook(endpoint.id, validPayment);

    const event = await waitForProcessing(res.body.data.eventId);
    expect(event.status).toBe('failed');
    expect(event.responseStatus).toBe(500);
    expect(event.errorMessage).toMatch(/Simulated downstream failure/);
    expect(event.responseBody.error).toBe(event.errorMessage);
    expect(event.attempts[0].status).toBe('failed');
  });
});

describe('withTimeout (unit)', () => {
  test('rejects with ProcessingTimeoutError when the promise never settles', async () => {
    const never = new Promise(() => {});
    await expect(withTimeout(never, 20)).rejects.toBeInstanceOf(ProcessingTimeoutError);
    await expect(withTimeout(never, 20)).rejects.toThrow('Processing timed out after 20 ms');
  });

  test('passes through a result that arrives in time, and 0 disables the limit', async () => {
    await expect(withTimeout(Promise.resolve('ok'), 1000)).resolves.toBe('ok');
    await expect(withTimeout(Promise.resolve('ok'), 0)).resolves.toBe('ok');
  });
});

describe('Timeouts and recovery (integration)', () => {
  beforeAll(setupDatabase);
  afterEach(clearDatabase);
  afterAll(teardownDatabase);

  /** Makes an event look stuck: status "processing", last touched two minutes ago. */
  async function makeStuck(eventId) {
    // WebhookEvent uses timestamps: true, which would overwrite updatedAt with "now".
    await WebhookEvent.updateOne(
      { eventId },
      { $set: { status: 'processing', updatedAt: new Date(Date.now() - 2 * 60_000) } },
      { timestamps: false },
    );
  }

  test('an attempt that runs past PROCESSING_TIMEOUT_MS is recorded as a failed 504', async () => {
    const saved = { timeout: env.PROCESSING_TIMEOUT_MS, latency: env.SIMULATED_LATENCY_MS };
    // The simulated processor always waits at least 20 ms when latency is on, so 1 ms always times out.
    env.PROCESSING_TIMEOUT_MS = 1;
    env.SIMULATED_LATENCY_MS = 100;
    try {
      const { agent } = await createAuthedAgent();
      const { endpoint } = await createEndpoint(agent);
      const res = await sendWebhook(endpoint.id, validPayment);

      const event = await waitForProcessing(res.body.data.eventId);
      expect(event.status).toBe('failed');
      expect(event.responseStatus).toBe(504);
      expect(event.errorMessage).toBe('Processing timed out after 1 ms');
      expect(event.attempts).toHaveLength(1);
      expect(event.attempts[0]).toMatchObject({ status: 'failed', responseStatus: 504 });
    } finally {
      env.PROCESSING_TIMEOUT_MS = saved.timeout;
      env.SIMULATED_LATENCY_MS = saved.latency;
      await new Promise((resolve) => setTimeout(resolve, 150)); // let the abandoned attempt finish
    }
  });

  test('recoverStuckEvents re-runs an event stuck in "processing" for over a minute', async () => {
    const { agent } = await createAuthedAgent();
    const { endpoint } = await createEndpoint(agent);
    const res = await sendWebhook(endpoint.id, validPayment);
    const { eventId } = res.body.data;
    await waitForProcessing(eventId);
    await makeStuck(eventId);

    expect(await recoverStuckEvents()).toBe(1);
    const event = await WebhookEvent.findOne({ eventId }).lean();
    expect(event.status).toBe('success');
    expect(event.attempts).toHaveLength(2);
    expect(event.attempts[1]).toMatchObject({ attemptNumber: 2, type: 'recovery' });
  });

  test('recoverStuckEvents leaves recently updated events alone', async () => {
    const { agent } = await createAuthedAgent();
    const { endpoint } = await createEndpoint(agent);
    const res = await sendWebhook(endpoint.id, validPayment);
    await waitForProcessing(res.body.data.eventId);
    await WebhookEvent.updateOne({ eventId: res.body.data.eventId }, { $set: { status: 'processing' } });

    expect(await recoverStuckEvents()).toBe(0);
  });

  test('the periodic sweep recovers a stuck event while the server is running', async () => {
    const { agent } = await createAuthedAgent();
    const { endpoint } = await createEndpoint(agent);
    const res = await sendWebhook(endpoint.id, validPayment);
    const { eventId } = res.body.data;
    await waitForProcessing(eventId);
    await makeStuck(eventId);

    const messages = [];
    const stop = startRecoverySweep({ intervalMs: 25, log: (m) => messages.push(m) });
    try {
      const event = await waitForProcessing(eventId, 3000);
      expect(event.attempts.at(-1).type).toBe('recovery');
      await new Promise((resolve) => setTimeout(resolve, 60)); // let the log line be written
      expect(messages).toContain('[recovery] recovered 1 stuck event(s)');
    } finally {
      stop();
    }
  });
});

describe('Event types that match built-in object properties', () => {
  beforeAll(setupDatabase);
  afterEach(clearDatabase);
  afterAll(teardownDatabase);

  // The event type comes from the sender. A plain handlers[type] lookup used to find
  // inherited properties, which left "constructor"/"toString" events stuck in "processing".
  test.each(['constructor', 'toString', 'hasOwnProperty', '__proto__', 'valueOf'])(
    'an event of type "%s" is processed as a normal unhandled event',
    async (type) => {
      const { agent } = await createAuthedAgent();
      const { endpoint } = await createEndpoint(agent);
      const res = await sendWebhook(endpoint.id, { event: type });

      const event = await waitForProcessing(res.body.data.eventId);
      expect(event.status).toBe('success');
      expect(event.responseStatus).toBe(200);
      expect(event.responseBody.handled).toBe(false);
      expect(event.attempts).toHaveLength(1);
      expect(event.attempts[0]).toMatchObject({ status: 'success', responseStatus: 200 });
    },
  );
});
