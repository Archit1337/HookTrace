import Endpoint from '../models/Endpoint.js';
import WebhookEvent from '../models/WebhookEvent.js';
import ApiError from '../utils/ApiError.js';
import { decrypt, verifySignature } from '../utils/crypto.js';
import { newEventId } from '../utils/ids.js';

export const SIGNATURE_HEADER = 'x-hooktrace-signature';

// Headers that may carry credentials. We keep the key (useful for debugging)
// but never store the value.
const SENSITIVE_HEADERS = new Set([
  'authorization',
  'proxy-authorization',
  'cookie',
  'set-cookie',
  'x-api-key',
  'x-auth-token',
]);

export function redactHeaders(headers) {
  const safe = {};
  for (const [key, value] of Object.entries(headers)) {
    safe[key] = SENSITIVE_HEADERS.has(key.toLowerCase()) ? '[REDACTED]' : value;
  }
  return safe;
}

/**
 * Works out a human-readable event type. Providers put it in different places:
 * body "event" (Razorpay), body "type" (Stripe), X-GitHub-Event header (GitHub).
 */
export function detectEventType(payload, headers) {
  const candidates = [
    payload?.event,
    payload?.type,
    payload?.eventType,
    headers['x-event-type'],
    headers['x-github-event'] && `github.${headers['x-github-event']}`,
  ];
  const found = candidates.find((value) => typeof value === 'string' && value.trim());
  return found ? found.trim().slice(0, 120) : 'unknown';
}

// Real webhook payloads are a few levels deep. MongoDB rejects very deep documents,
// so we refuse them up front with a 400 instead of failing the insert with a 500
// (which would make the sender retry the same request again and again).
export const MAX_PAYLOAD_DEPTH = 32;

/** Nesting depth of a parsed JSON value (a scalar is 0, {} or [] is 1). Iterative, so no stack overflow. */
export function jsonDepth(value) {
  let max = 0;
  const stack = [[value, 0]];
  while (stack.length) {
    const [node, depth] = stack.pop();
    if (node === null || typeof node !== 'object') continue;
    const level = depth + 1;
    if (level > max) max = level;
    if (max > MAX_PAYLOAD_DEPTH) return max; // deep enough to reject; stop walking
    for (const child of Object.values(node)) stack.push([child, level]);
  }
  return max;
}

function parseJsonBody(rawBody) {
  if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
    throw new ApiError(400, 'EMPTY_BODY', 'Request body is empty. Send a JSON payload.');
  }
  let payload;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new ApiError(400, 'INVALID_JSON', 'Request body is not valid JSON');
  }
  if (payload === null || typeof payload !== 'object') {
    throw new ApiError(400, 'INVALID_PAYLOAD', 'JSON payload must be an object or an array');
  }
  if (jsonDepth(payload) > MAX_PAYLOAD_DEPTH) {
    throw new ApiError(400, 'PAYLOAD_TOO_DEEP', `JSON payload is nested more than ${MAX_PAYLOAD_DEPTH} levels deep`);
  }
  return payload;
}

/**
 * Validates and durably stores one incoming webhook.
 * Returns the saved event. Processing happens separately, AFTER the sender
 * has been told we received it.
 */
export async function ingestWebhook({ endpointId, method, headers, rawBody, sourceIp }) {
  // 1. Identify the endpoint (include the hidden encrypted secret for verification).
  const endpoint = await Endpoint.findOne({ endpointId }).select('+signingSecret');
  if (!endpoint) throw new ApiError(404, 'ENDPOINT_NOT_FOUND', 'No webhook endpoint exists at this URL');
  if (!endpoint.isActive) {
    throw new ApiError(403, 'ENDPOINT_INACTIVE', 'This endpoint is inactive and is not accepting events');
  }

  // 2. Verify the signature against the RAW bytes, before trusting the payload.
  //    Re-serialising parsed JSON could change whitespace/key order and break the HMAC.
  let signatureVerified = null;
  if (endpoint.signingSecret) {
    const secret = decrypt(endpoint.signingSecret);
    if (!verifySignature(secret, rawBody ?? Buffer.alloc(0), headers[SIGNATURE_HEADER])) {
      throw new ApiError(
        401,
        'INVALID_SIGNATURE',
        `Missing or invalid ${SIGNATURE_HEADER} header. Expected "sha256=<HMAC-SHA256 hex of raw body>".`,
      );
    }
    signatureVerified = true;
  }

  // 3. Parse and validate the JSON body.
  const payload = parseJsonBody(rawBody);

  // 4. Persist. Only after this succeeds may we acknowledge the webhook.
  //    If the insert throws, the error handler returns 5xx and the provider retries.
  return WebhookEvent.create({
    eventId: newEventId(),
    userId: endpoint.userId,
    endpoint: endpoint._id,
    eventType: detectEventType(payload, headers),
    method,
    headers: redactHeaders(headers),
    payload,
    sizeBytes: rawBody.length,
    sourceIp,
    signatureVerified,
    receivedAt: new Date(),
    status: 'pending',
  });
}
