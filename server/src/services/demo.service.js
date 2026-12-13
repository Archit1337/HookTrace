import Endpoint from '../models/Endpoint.js';
import WebhookEvent from '../models/WebhookEvent.js';
import { newEndpointId, newEventId } from '../utils/ids.js';
import { processWebhook } from './processor.service.js';

/*
 * DEMONSTRATION DATA
 * ------------------
 * Creates sample endpoints and events for one user so the dashboard has
 * something to show. Everything created here has isDemo: true and is shown
 * with a "Demo" badge in the UI. The processing results are NOT invented:
 * each attempt is produced by the real (simulated) processor, only the
 * timestamps are spread over the past week.
 */

const DEMO_ENDPOINTS = [
  { name: 'Payments (Razorpay-style)', description: 'Demo: payment lifecycle events', failureMode: 'none' },
  { name: 'Orders Service', description: 'Demo: order created/updated events', failureMode: 'first_attempt' },
  { name: 'GitHub CI Hook', description: 'Demo: repository push events', failureMode: 'none' },
];

// [endpointIndex, payload, extraHeaders]
const SAMPLE_EVENTS = [
  [0, { event: 'payment.success', paymentId: 'pay_Nx81kQ', amount: 2000, currency: 'INR', orderId: 'order_1001' }],
  [0, { event: 'payment.success', paymentId: 'pay_Nx82aZ', amount: 499, currency: 'INR', orderId: 'order_1002' }],
  [0, { event: 'payment.failed', paymentId: 'pay_Nx83bY', reason: 'card_declined', orderId: 'order_1003' }],
  [0, { event: 'payment.success', paymentId: 'pay_Nx84cX', currency: 'INR', orderId: 'order_1004' }], // missing amount -> 422
  [0, { event: 'payment.success', paymentId: 'pay_Nx85dW', amount: 12999, currency: 'INR' }, { 'x-hooktrace-simulate': 'fail-once' }],
  [0, { event: 'payment.captured', paymentId: 'pay_Nx86eV', amount: 750, currency: 'USD' }],
  [1, { event: 'order.created', orderId: 'order_1001', items: 3, total: 2000 }],
  [1, { event: 'order.updated', orderId: 'order_1001', status: 'shipped' }],
  [1, { event: 'order.created', orderId: 'order_1005', items: 1, total: 349 }],
  [1, { event: 'order.updated', status: 'cancelled' }], // missing orderId -> 422 on every attempt
  [2, { ref: 'refs/heads/main', repository: { full_name: 'acme/storefront' }, commits: [{ id: 'a1' }, { id: 'b2' }] }, { 'x-github-event': 'push' }],
  [2, { ref: 'refs/heads/feature/checkout', repository: { full_name: 'acme/storefront' }, commits: [{ id: 'c3' }] }, { 'x-github-event': 'push' }],
  [2, { ref: 'refs/heads/main', repository: 'acme/api', commits: [] }, { 'x-github-event': 'push' }, { 'x-hooktrace-simulate': 'fail' }],
];

const BASE_HEADERS = {
  'content-type': 'application/json',
  'user-agent': 'HookTrace-Demo/1.0',
  'x-hooktrace-demo': 'true',
};

// Small deterministic pseudo-random generator so demo data looks the same every time.
function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

export async function seedDemoData(userId, { eventCount = 48 } = {}) {
  await clearDemoData(userId);
  const random = seededRandom(42);

  const endpoints = await Endpoint.insertMany(
    DEMO_ENDPOINTS.map((ep) => ({
      userId,
      endpointId: newEndpointId(),
      name: ep.name,
      description: ep.description,
      simulation: { failureMode: ep.failureMode, failureRate: 0.3 },
      isDemo: true,
    })),
  );

  const now = Date.now();
  const events = [];
  for (let i = 0; i < eventCount; i += 1) {
    const [endpointIndex, payload, ...headerSets] = SAMPLE_EVENTS[i % SAMPLE_EVENTS.length];
    const endpoint = endpoints[endpointIndex];
    const headers = Object.assign({}, BASE_HEADERS, ...headerSets);
    const eventType = payload.event ?? (headers['x-github-event'] ? `github.${headers['x-github-event']}` : 'unknown');
    const receivedAt = new Date(now - random() * 7 * 24 * 60 * 60 * 1000);
    const draft = { eventType, payload, headers };

    // Run the real processor once; replay roughly half of the failures so the
    // demo shows both "recovered" and "still failing" events.
    const attempts = [];
    let clock = receivedAt.getTime() + 50;
    const maxAttempts = 1 + (random() < 0.5 ? 1 : 0);
    for (let n = 1; n <= maxAttempts; n += 1) {
      const result = await processWebhook(draft, endpoint, n, { latencyMs: 0, random });
      const durationMs = 15 + Math.floor(random() * 220);
      attempts.push({
        attemptNumber: n,
        type: n === 1 ? 'initial' : 'replay',
        status: result.status,
        startedAt: new Date(clock),
        completedAt: new Date(clock + durationMs),
        durationMs,
        responseStatus: result.responseStatus,
        responseBody: result.responseBody,
        errorMessage: result.errorMessage,
      });
      if (result.status === 'success') break;
      clock += 20 * 60 * 1000 + durationMs; // replay ~20 minutes later
    }
    const last = attempts.at(-1);
    const body = JSON.stringify(payload);

    events.push({
      eventId: newEventId(),
      userId,
      endpoint: endpoint._id,
      eventType,
      method: 'POST',
      headers: { ...headers, 'content-length': String(Buffer.byteLength(body)) },
      payload,
      sizeBytes: Buffer.byteLength(body),
      sourceIp: '203.0.113.10', // documentation-reserved IP (RFC 5737)
      signatureVerified: null,
      receivedAt,
      status: last.status,
      processedAt: last.completedAt,
      responseStatus: last.responseStatus,
      responseBody: last.responseBody,
      errorMessage: last.errorMessage,
      durationMs: last.durationMs,
      attempts,
      attemptCount: attempts.length,
      isDemo: true,
    });
  }

  await WebhookEvent.insertMany(events);
  return { endpoints: endpoints.length, events: events.length };
}

export async function clearDemoData(userId) {
  const demoEndpoints = await Endpoint.find({ userId, isDemo: true }).select('_id').lean();
  const ids = demoEndpoints.map((e) => e._id);
  const { deletedCount: events } = await WebhookEvent.deleteMany({ userId, endpoint: { $in: ids } });
  const { deletedCount: endpoints } = await Endpoint.deleteMany({ userId, isDemo: true });
  return { endpoints, events };
}
