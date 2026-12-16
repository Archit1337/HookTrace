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

/** Creates one user with two endpoints and a known mix of events. */
async function scenario() {
  const { agent } = await createAuthedAgent();
  const { endpoint: payments } = await createEndpoint(agent, { name: 'Payments' });
  const { endpoint: broken } = await createEndpoint(agent, {
    name: 'Broken',
    simulation: { failureMode: 'always' },
  });

  const ids = [];
  for (let i = 0; i < 3; i += 1) {
    ids.push((await sendWebhook(payments.id, { ...validPayment, paymentId: `pay_${i}` })).body.data.eventId);
  }
  ids.push((await sendWebhook(broken.id, { event: 'order.created', orderId: 'o1' })).body.data.eventId);
  ids.push((await sendWebhook(broken.id, { event: 'order.created', orderId: 'o2' })).body.data.eventId);
  for (const id of ids) await waitForProcessing(id);

  return { agent, payments, broken, ids };
}

describe('Events listing, filtering and details', () => {
  test('lists events newest first with pagination metadata', async () => {
    const { agent } = await scenario();
    const res = await agent.get('/api/events?limit=2&page=1').expect(200);

    expect(res.body.data.items).toHaveLength(2);
    expect(res.body.data.pagination).toEqual({ page: 1, limit: 2, total: 5, totalPages: 3 });
    const [first, second] = res.body.data.items;
    expect(new Date(first.receivedAt) >= new Date(second.receivedAt)).toBe(true);
    // List items are lightweight: no payload/headers.
    expect(first.payload).toBeUndefined();
  });

  test('filters by status, endpoint and event type on the server', async () => {
    const { agent, broken } = await scenario();

    const failed = await agent.get('/api/events?status=failed').expect(200);
    expect(failed.body.data.pagination.total).toBe(2);
    expect(failed.body.data.items.every((e) => e.status === 'failed')).toBe(true);
    // Status counts ignore the status filter itself (they power the explorer's tabs).
    expect(failed.body.data.statusCounts).toMatchObject({ all: 5, success: 3, failed: 2, pending: 0 });

    const byEndpoint = await agent.get(`/api/events?endpoint=${broken.id}`).expect(200);
    expect(byEndpoint.body.data.pagination.total).toBe(2);
    expect(byEndpoint.body.data.statusCounts.all).toBe(2);

    const byType = await agent.get('/api/events?eventType=payment.success').expect(200);
    expect(byType.body.data.pagination.total).toBe(3);
  });

  test('searches by (partial) event id', async () => {
    const { agent, ids } = await scenario();
    const fragment = ids[0].slice(4, 12);
    const res = await agent.get(`/api/events?q=${fragment}`).expect(200);
    expect(res.body.data.items.map((e) => e.id)).toContain(ids[0]);
  });

  test('search also matches part of the event type, ignoring case', async () => {
    const { agent } = await scenario();
    const res = await agent.get('/api/events?q=PAYMENT.SUC').expect(200);
    expect(res.body.data.pagination.total).toBe(3);
    expect(res.body.data.items.every((e) => e.eventType === 'payment.success')).toBe(true);
  });

  test('treats regex characters in search literally', async () => {
    const { agent } = await scenario();
    const res = await agent.get('/api/events?q=.*').expect(200);
    expect(res.body.data.pagination.total).toBe(0);
  });

  test('filters by date range and validates it', async () => {
    const { agent } = await scenario();
    const future = new Date(Date.now() + 60_000).toISOString();
    const res = await agent.get(`/api/events?from=${future}`).expect(200);
    expect(res.body.data.pagination.total).toBe(0);

    await agent.get(`/api/events?from=${future}&to=2020-01-01`).expect(400);
  });

  test('ignores empty filter values', async () => {
    const { agent } = await scenario();
    const res = await agent.get('/api/events?status=&q=&endpoint=').expect(200);
    expect(res.body.data.pagination.total).toBe(5);
  });

  test('returns full event details including headers, payload and attempts', async () => {
    const { agent, ids } = await scenario();
    const res = await agent.get(`/api/events/${ids[0]}`).expect(200);
    const { event } = res.body.data;
    expect(event).toMatchObject({ id: ids[0], method: 'POST', status: 'success' });
    expect(event.payload.paymentId).toBe('pay_0');
    expect(event.headers['content-type']).toBe('application/json');
    expect(event.attempts).toHaveLength(1);
    expect(event.endpoint.name).toBe('Payments');
  });

  test('returns 404 for unknown events and 400 for malformed ids', async () => {
    const { agent } = await createAuthedAgent();
    await agent.get('/api/events/evt_0000000000000000').expect(404);
    await agent.get('/api/events/bad-id').expect(400);
  });

  test("never returns another user's events", async () => {
    const { ids } = await scenario();
    const { agent: other } = await createAuthedAgent();

    const list = await other.get('/api/events').expect(200);
    expect(list.body.data.pagination.total).toBe(0);
    await other.get(`/api/events/${ids[0]}`).expect(404);
  });

  test('lists distinct event types for the filter dropdown', async () => {
    const { agent } = await scenario();
    const res = await agent.get('/api/events/types').expect(200);
    expect(res.body.data.eventTypes).toEqual(['order.created', 'payment.success']);
  });
});

describe('Dashboard statistics', () => {
  test('are computed from real data and update after a replay', async () => {
    const { agent, ids } = await scenario();

    const before = await agent.get('/api/events/stats?range=7d').expect(200);
    expect(before.body.data.totals).toMatchObject({ total: 5, success: 3, failed: 2, pending: 0, successRate: 60 });
    expect(before.body.data.timeline).toHaveLength(7);
    // Window comparison and latency percentiles come from the same real events.
    expect(before.body.data.window).toMatchObject({ total: 5, success: 3, failed: 2, successRate: 60 });
    expect(before.body.data.previous).toMatchObject({ total: 0, successRate: null });
    expect(typeof before.body.data.window.p50Ms).toBe('number');
    expect(before.body.data.window.p95Ms).toBeGreaterThanOrEqual(before.body.data.window.p50Ms);
    expect(before.body.data.timeline.at(-1)).toHaveProperty('avgDurationMs');
    const todays = before.body.data.timeline.at(-1);
    expect(todays.success + todays.failed).toBe(5);
    expect(before.body.data.recentFailures).toHaveLength(2);
    expect(before.body.data.byEndpoint.map((e) => e.name).sort()).toEqual(['Broken', 'Payments']);

    // Make the broken endpoint healthy, replay one failure, and check the numbers move.
    const failedId = before.body.data.recentFailures[0].id;
    const { broken } = { broken: before.body.data.byEndpoint.find((e) => e.name === 'Broken') };
    await agent.patch(`/api/endpoints/${broken.id}`).send({ simulation: { failureMode: 'none' } }).expect(200);
    await agent.post(`/api/events/${failedId}/replay`).expect(200);

    const after = await agent.get('/api/events/stats').expect(200);
    expect(after.body.data.totals).toMatchObject({ success: 4, failed: 1, successRate: 80, recoveredByReplay: 1 });
    expect(ids).toContain(failedId);
  });

  test('returns zeros and a null success rate for a new user', async () => {
    const { agent } = await createAuthedAgent();
    const res = await agent.get('/api/events/stats?range=24h').expect(200);
    expect(res.body.data.totals).toMatchObject({ total: 0, successRate: null });
    expect(res.body.data.timeline).toHaveLength(24);
  });

  test('rejects an unsupported range', async () => {
    const { agent } = await createAuthedAgent();
    await agent.get('/api/events/stats?range=1y').expect(400);
  });
});

describe('Demo data', () => {
  test('seeds clearly-marked demo data for the current user and can remove it', async () => {
    const { agent } = await createAuthedAgent();

    const seeded = await agent.post('/api/demo/seed').expect(201);
    expect(seeded.body.data).toEqual({ endpoints: 3, events: 48 });

    const list = await agent.get('/api/events?limit=100').expect(200);
    expect(list.body.data.items.every((e) => e.isDemo)).toBe(true);
    const stats = await agent.get('/api/events/stats?range=30d').expect(200);
    expect(stats.body.data.totals.failed).toBeGreaterThan(0);
    expect(stats.body.data.totals.recoveredByReplay).toBeGreaterThan(0);

    const cleared = await agent.delete('/api/demo').expect(200);
    expect(cleared.body.data).toEqual({ endpoints: 3, events: 48 });
  });
});
