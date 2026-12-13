import Endpoint from '../src/models/Endpoint.js';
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

describe('Endpoints API', () => {
  test('creates an endpoint with a unique public id and URL', async () => {
    const { agent } = await createAuthedAgent();
    const res = await agent
      .post('/api/endpoints')
      .send({ name: 'Payments', description: 'Razorpay events' });

    expect(res.status).toBe(201);
    const { endpoint, signingSecret } = res.body.data;
    expect(endpoint.id).toMatch(/^ep_[a-z0-9]{16}$/);
    expect(endpoint.url).toMatch(new RegExp(`/api/webhooks/${endpoint.id}$`));
    expect(endpoint).toMatchObject({ name: 'Payments', isActive: true, hasSigningSecret: false });
    expect(signingSecret).toBeNull();
  });

  test('returns a generated signing secret once and stores it encrypted', async () => {
    const { agent } = await createAuthedAgent();
    const { endpoint, signingSecret } = await createEndpoint(agent, { generateSecret: true });

    expect(signingSecret).toMatch(/^whsec_/);
    const stored = await Endpoint.findOne({ endpointId: endpoint.id }).select('+signingSecret').lean();
    expect(stored.signingSecret).not.toContain(signingSecret); // encrypted, not plain text

    // Never exposed again by read APIs.
    const fetched = await agent.get(`/api/endpoints/${endpoint.id}`);
    expect(JSON.stringify(fetched.body)).not.toContain(signingSecret);
    expect(fetched.body.data.endpoint.hasSigningSecret).toBe(true);
  });

  test('rejects invalid input (400)', async () => {
    const { agent } = await createAuthedAgent();
    const res = await agent
      .post('/api/endpoints')
      .send({ name: 'x', simulation: { failureMode: 'explode' } });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('lists endpoints with event counts from real data', async () => {
    const { agent } = await createAuthedAgent();
    const { endpoint } = await createEndpoint(agent, { name: 'Counted' });
    const sent = await sendWebhook(endpoint.id, validPayment);
    await waitForProcessing(sent.body.data.eventId);

    const res = await agent.get('/api/endpoints');
    expect(res.status).toBe(200);
    expect(res.body.data.endpoints).toHaveLength(1);
    expect(res.body.data.endpoints[0].stats.total).toBe(1);
    // 24 hourly buckets for the sparkline; the event just sent is in the latest one.
    const { activity } = res.body.data.endpoints[0];
    expect(activity).toHaveLength(24);
    expect(activity.at(-1).total).toBe(1);
  });

  test('updates name, active flag and simulation settings', async () => {
    const { agent } = await createAuthedAgent();
    const { endpoint } = await createEndpoint(agent);

    const res = await agent
      .patch(`/api/endpoints/${endpoint.id}`)
      .send({ name: 'Renamed', isActive: false, simulation: { failureMode: 'always' } });

    expect(res.status).toBe(200);
    expect(res.body.data.endpoint).toMatchObject({
      name: 'Renamed',
      isActive: false,
      simulation: { failureMode: 'always' },
    });
  });

  test('rotates and removes the signing secret', async () => {
    const { agent } = await createAuthedAgent();
    const { endpoint, signingSecret: first } = await createEndpoint(agent, { generateSecret: true });

    const rotated = await agent.post(`/api/endpoints/${endpoint.id}/rotate-secret`).expect(200);
    expect(rotated.body.data.signingSecret).toMatch(/^whsec_/);
    expect(rotated.body.data.signingSecret).not.toBe(first);

    const removed = await agent.delete(`/api/endpoints/${endpoint.id}/secret`).expect(200);
    expect(removed.body.data.endpoint.hasSigningSecret).toBe(false);
  });

  test('deletes an endpoint together with its events', async () => {
    const { agent } = await createAuthedAgent();
    const { endpoint } = await createEndpoint(agent);
    const sent = await sendWebhook(endpoint.id, validPayment);
    await waitForProcessing(sent.body.data.eventId);

    const res = await agent.delete(`/api/endpoints/${endpoint.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.deletedEvents).toBe(1);
    expect(await Endpoint.countDocuments()).toBe(0);
    expect(await WebhookEvent.countDocuments()).toBe(0);
  });

  test("isolates users: one user cannot see or modify another user's endpoint", async () => {
    const alice = await createAuthedAgent();
    const bob = await createAuthedAgent();
    const { endpoint } = await createEndpoint(alice.agent);

    await bob.agent.get(`/api/endpoints/${endpoint.id}`).expect(404);
    await bob.agent.patch(`/api/endpoints/${endpoint.id}`).send({ name: 'Hacked' }).expect(404);
    await bob.agent.delete(`/api/endpoints/${endpoint.id}`).expect(404);
    const bobList = await bob.agent.get('/api/endpoints');
    expect(bobList.body.data.endpoints).toHaveLength(0);
  });

  test('rejects malformed endpoint ids (400)', async () => {
    const { agent } = await createAuthedAgent();
    const res = await agent.get('/api/endpoints/not-an-id');
    expect(res.status).toBe(400);
  });
});
