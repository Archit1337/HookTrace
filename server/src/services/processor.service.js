import env from '../config/env.js';

/*
 * SIMULATED webhook processor.
 * ============================
 * HookTrace does not talk to Razorpay, Stripe or GitHub. This module stands in
 * for "your application's business logic" so we can demonstrate what happens
 * when processing succeeds or fails. It is deterministic and side-effect free:
 * it only *describes* what a real handler would have done.
 *
 * A processing result always has the shape:
 *   { status: 'success' | 'failed', responseStatus, responseBody, errorMessage }
 *
 * Failures can come from three places, checked in this order:
 *   1. The X-HookTrace-Simulate header on the original request
 *      ("fail" = fail every attempt, "fail-once" = fail only the first attempt).
 *   2. The endpoint's configured failure mode (none / always / first_attempt / random).
 *   3. Payload validation by the handler registered for the event type
 *      (e.g. payment.success without an amount). These fail on every attempt,
 *      because replaying the same bad payload cannot fix it.
 */

const success = (responseStatus, responseBody) => ({
  status: 'success',
  responseStatus,
  responseBody,
  errorMessage: null,
});

const failure = (responseStatus, errorMessage, extra = {}) => ({
  status: 'failed',
  responseStatus,
  responseBody: { error: errorMessage, ...extra },
  errorMessage,
});

// ---------- payload checks shared by handlers ----------
function missingFields(payload, checks) {
  const problems = [];
  for (const [field, test, message] of checks) {
    if (!test(payload?.[field])) problems.push(`${field} ${message}`);
  }
  return problems;
}

const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;
const isPositiveNumber = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const isCurrency = (v) => typeof v === 'string' && /^[A-Z]{3}$/.test(v);

function validationFailure(problems) {
  return failure(422, `Payload validation failed: ${problems.join('; ')}`, { validationErrors: problems });
}

// ---------- handlers per event type ----------
const handlers = {
  'payment.success': (p) => {
    const problems = missingFields(p, [
      ['paymentId', isNonEmptyString, 'is required'],
      ['amount', isPositiveNumber, 'must be a positive number'],
      ['currency', isCurrency, 'must be a 3-letter ISO code such as INR'],
    ]);
    if (problems.length) return validationFailure(problems);
    return success(200, {
      message: `Payment ${p.paymentId} recorded as paid (simulated)`,
      orderStatus: 'confirmed',
      amount: p.amount,
      currency: p.currency,
    });
  },

  'payment.failed': (p) => {
    const problems = missingFields(p, [['paymentId', isNonEmptyString, 'is required']]);
    if (problems.length) return validationFailure(problems);
    return success(200, {
      message: `Payment ${p.paymentId} marked as failed; customer notified (simulated)`,
      orderStatus: 'payment_failed',
      reason: p.reason ?? null,
    });
  },

  'order.created': (p) => {
    const problems = missingFields(p, [['orderId', isNonEmptyString, 'is required']]);
    if (problems.length) return validationFailure(problems);
    return success(201, { message: `Order ${p.orderId} created (simulated)`, orderStatus: 'created' });
  },

  'order.updated': (p) => {
    const problems = missingFields(p, [['orderId', isNonEmptyString, 'is required']]);
    if (problems.length) return validationFailure(problems);
    return success(200, {
      message: `Order ${p.orderId} updated (simulated)`,
      orderStatus: p.status ?? 'updated',
    });
  },

  'github.push': (p) => {
    const problems = missingFields(p, [
      ['ref', isNonEmptyString, 'is required'],
      ['repository', (v) => isNonEmptyString(v) || isNonEmptyString(v?.full_name), 'is required'],
    ]);
    if (problems.length) return validationFailure(problems);
    const repo = typeof p.repository === 'string' ? p.repository : p.repository.full_name;
    const commits = Array.isArray(p.commits) ? p.commits.length : 0;
    return success(200, {
      message: `Push to ${repo}@${p.ref} with ${commits} commit(s) queued for CI (simulated)`,
    });
  },
};

// Provider-style aliases map onto the same handlers.
handlers['payment.captured'] = handlers['payment.success'];
handlers.push = handlers['github.push'];

function simulatedFailure(event, endpoint, attemptNumber, random) {
  const directive = String(event.headers?.['x-hooktrace-simulate'] ?? '').toLowerCase();
  if (directive === 'fail') {
    return failure(500, 'Simulated failure requested via X-HookTrace-Simulate: fail');
  }
  if (directive === 'fail-once' && attemptNumber === 1) {
    return failure(503, 'Simulated transient failure requested via X-HookTrace-Simulate: fail-once');
  }

  const { failureMode = 'none', failureRate = 0.3 } = endpoint?.simulation ?? {};
  switch (failureMode) {
    case 'always':
      return failure(500, 'Simulated downstream failure: order service unavailable (endpoint failure mode: always)');
    case 'first_attempt':
      return attemptNumber === 1
        ? failure(503, 'Simulated transient failure: database timeout on first attempt (endpoint failure mode: first_attempt)')
        : null;
    case 'random':
      return random() < failureRate
        ? failure(500, `Simulated random failure (endpoint failure mode: random, rate ${Math.round(failureRate * 100)}%)`)
        : null;
    default:
      return null;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Runs the simulated business logic for one attempt.
 * @param {object} event       the WebhookEvent (needs payload, headers, eventType)
 * @param {object} endpoint    the Endpoint (needs simulation settings)
 * @param {number} attemptNumber 1 for the first attempt, 2+ for replays
 * @param {object} [options]   { random, latencyMs } – injectable for tests and seeding
 */
export async function processWebhook(event, endpoint, attemptNumber, options = {}) {
  const random = options.random ?? Math.random;
  const maxLatency = options.latencyMs ?? env.SIMULATED_LATENCY_MS;
  if (maxLatency > 0) await sleep(20 + Math.floor(random() * maxLatency));

  const forced = simulatedFailure(event, endpoint, attemptNumber, random);
  if (forced) return forced;

  // Object.hasOwn, not handlers[type]: the event type comes from the request, and a
  // plain lookup would also find inherited properties such as "constructor" or "toString".
  const handler = Object.hasOwn(handlers, event.eventType) ? handlers[event.eventType] : null;
  if (!handler) {
    return success(200, {
      message: `Event accepted. No handler registered for type "${event.eventType}" (simulated)`,
      handled: false,
    });
  }
  return handler(event.payload);
}

export const SUPPORTED_EVENT_TYPES = Object.keys(handlers);
