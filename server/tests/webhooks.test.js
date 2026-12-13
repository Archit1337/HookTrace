import request from 'supertest';
import WebhookEvent from '../src/models/WebhookEvent.js';
import { MAX_PAYLOAD_DEPTH } from '../src/services/ingestion.service.js';
import { signPayload } from '../src/utils/crypto.js';
import {
  app,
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

async function endpointFor(body) {
  const { agent } = await createAuthedAgent();
  const data = await createEndpoint(agent, body);
  return { agent, ...data };
}

describe('Webhook ingestion', () => {
  test('accepts a valid JSON webhook with 202 and persists it before processing', async () => {
    const { endpoint } = await endpointFor();
    const res = await sendWebhook(endpoint.id, validPayment, { 'X-Request-Id': 'req-42' });

    expect(res.status).toBe(202);
    expect(res.body.data.eventId).toMatch(/^evt_[a-z0-9]{16}$/);

    const stored = await WebhookEvent.findOne({ eventId: res.body.data.eventId }).lean();
    expect(stored).not.toBeNull();
    expect(stored.payload).toEqual(validPayment);
    expect(stored.method).toBe('POST');
    expect(stored.eventType).toBe('payment.success');
    expect(stored.headers['x-request-id']).toBe('req-42');
    expect(stored.sizeBytes).toBe(Buffer.byteLength(JSON.stringify(validPayment)));
  });

  test('redacts sensitive headers before storing them', async () => {
    const { endpoint } = await endpointFor();
    const res = await sendWebhook(endpoint.id, validPayment, {
      Authorization: 'Bearer super-secret',
      Cookie: 'session=abc',
    });

    const stored = await WebhookEvent.findOne({ eventId: res.body.data.eventId }).lean();
    expect(stored.headers.authorization).toBe('[REDACTED]');
    expect(stored.headers.cookie).toBe('[REDACTED]');
    expect(JSON.stringify(stored)).not.toContain('super-secret');
  });

  test('detects the event type from GitHub-style headers', async () => {
    const { endpoint } = await endpointFor();
    const res = await sendWebhook(
      endpoint.id,
      { ref: 'refs/heads/main', repository: { full_name: 'acme/app' } },
      { 'X-GitHub-Event': 'push' },
    );
    const stored = await waitForProcessing(res.body.data.eventId);
    expect(stored.eventType).toBe('github.push');
    expect(stored.status).toBe('success');
  });

  test('rejects invalid JSON (400) without storing anything', async () => {
    const { endpoint } = await endpointFor();
    const res = await sendWebhook(endpoint.id, '{"event": "payment.success",');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
    expect(await WebhookEvent.countDocuments()).toBe(0);
  });

  test('rejects an empty body and non-object JSON (400)', async () => {
    const { endpoint } = await endpointFor();
    expect((await sendWebhook(endpoint.id, '')).body.error.code).toBe('EMPTY_BODY');
    expect((await sendWebhook(endpoint.id, '42')).body.error.code).toBe('INVALID_PAYLOAD');
  });

  test('returns 404 for an unknown endpoint', async () => {
    const res = await sendWebhook('ep_doesnotexist0000', validPayment);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('ENDPOINT_NOT_FOUND');
  });

  test('returns 403 for an inactive endpoint', async () => {
    const { agent, endpoint } = await endpointFor();
    await agent.patch(`/api/endpoints/${endpoint.id}`).send({ isActive: false }).expect(200);

    const res = await sendWebhook(endpoint.id, validPayment);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ENDPOINT_INACTIVE');
    expect(await WebhookEvent.countDocuments()).toBe(0);
  });

  test('returns 413 for an oversized payload', async () => {
    const { endpoint } = await endpointFor();
    // WEBHOOK_MAX_BYTES is 2048 in tests.
    const res = await sendWebhook(endpoint.id, { event: 'big', data: 'x'.repeat(5000) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  test('returns 405 for non-POST methods', async () => {
    const { agent, endpoint } = await endpointFor();
    const res = await agent.get(`/api/webhooks/${endpoint.id}`);
    expect(res.status).toBe(405);
  });

  describe('signature verification', () => {
    test('accepts a correctly signed request and marks it verified', async () => {
      const { endpoint, signingSecret } = await endpointFor({ generateSecret: true });
      const body = JSON.stringify(validPayment);

      const res = await sendWebhook(endpoint.id, body, {
        'X-HookTrace-Signature': signPayload(signingSecret, body),
      });

      expect(res.status).toBe(202);
      const stored = await WebhookEvent.findOne({ eventId: res.body.data.eventId }).lean();
      expect(stored.signatureVerified).toBe(true);
    });

    test('rejects a missing or wrong signature (401)', async () => {
      const { endpoint } = await endpointFor({ generateSecret: true });
      const body = JSON.stringify(validPayment);

      const missing = await sendWebhook(endpoint.id, body);
      const wrong = await sendWebhook(endpoint.id, body, {
        'X-HookTrace-Signature': signPayload('whsec_wrong', body),
      });

      expect(missing.status).toBe(401);
      expect(wrong.status).toBe(401);
      expect(wrong.body.error.code).toBe('INVALID_SIGNATURE');
      expect(await WebhookEvent.countDocuments()).toBe(0);
    });

    test('rejects a body modified after signing (signature is over raw bytes)', async () => {
      const { endpoint, signingSecret } = await endpointFor({ generateSecret: true });
      const signedBody = JSON.stringify(validPayment);
      const tamperedBody = JSON.stringify({ ...validPayment, amount: 1 });

      const res = await sendWebhook(endpoint.id, tamperedBody, {
        'X-HookTrace-Signature': signPayload(signingSecret, signedBody),
      });
      expect(res.status).toBe(401);
    });
  });
});

describe('Deeply nested payloads', () => {
  const nested = (levels) => `{"event":"x","d":${'['.repeat(levels - 1)}${']'.repeat(levels - 1)}}`;

  test('rejects a payload nested deeper than the limit with 400 instead of a 500', async () => {
    const { agent } = await createAuthedAgent();
    const { endpoint } = await createEndpoint(agent);
    const res = await request(app)
      .post(`/api/webhooks/${endpoint.id}`)
      .set('content-type', 'application/json')
      .send(nested(400));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_DEEP');
    expect(await WebhookEvent.countDocuments()).toBe(0);
  });

  test('accepts a payload exactly at the depth limit', async () => {
    const { agent } = await createAuthedAgent();
    const { endpoint } = await createEndpoint(agent);
    const res = await request(app)
      .post(`/api/webhooks/${endpoint.id}`)
      .set('content-type', 'application/json')
      .send(nested(MAX_PAYLOAD_DEPTH));
    expect(res.status).toBe(202);
  });
});
