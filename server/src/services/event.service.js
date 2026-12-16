import Endpoint from '../models/Endpoint.js';
import WebhookEvent from '../models/WebhookEvent.js';
import ApiError from '../utils/ApiError.js';

// Fields shown in the event list. Payload, headers and attempts can be large,
// so the list never loads them; the details endpoint does.
const LIST_FIELDS = 'eventId endpoint eventType status receivedAt processedAt responseStatus attemptCount durationMs isDemo';

/** Escapes user input so it is matched literally inside a regular expression. */
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function toEventSummary(event) {
  return {
    id: event.eventId,
    eventType: event.eventType,
    status: event.status,
    receivedAt: event.receivedAt,
    processedAt: event.processedAt,
    responseStatus: event.responseStatus,
    attemptCount: event.attemptCount,
    durationMs: event.durationMs,
    isDemo: event.isDemo,
    endpoint: event.endpoint?.endpointId
      ? { id: event.endpoint.endpointId, name: event.endpoint.name }
      : null,
  };
}

export function toEventDetails(event) {
  return {
    ...toEventSummary(event),
    method: event.method,
    headers: event.headers,
    payload: event.payload,
    sizeBytes: event.sizeBytes,
    sourceIp: event.sourceIp,
    signatureVerified: event.signatureVerified,
    responseBody: event.responseBody,
    errorMessage: event.errorMessage,
    attempts: event.attempts,
  };
}

/**
 * Builds the MongoDB filter from validated query params. All filtering happens
 * in the database (using our compound indexes), never by downloading
 * everything and filtering in React.
 */
async function buildFilter(userId, query) {
  const filter = { userId };
  if (query.status) filter.status = query.status;
  if (query.eventType) filter.eventType = query.eventType;
  if (query.q) {
    // Matches part of the event id (always lower case) or of the event type, e.g. "payment".
    const pattern = escapeRegex(query.q);
    filter.$or = [{ eventId: { $regex: pattern.toLowerCase() } }, { eventType: { $regex: pattern, $options: 'i' } }];
  }
  if (query.from || query.to) {
    filter.receivedAt = {};
    if (query.from) filter.receivedAt.$gte = query.from;
    if (query.to) filter.receivedAt.$lte = query.to;
  }
  if (query.endpoint) {
    const endpoint = await Endpoint.findOne({ endpointId: query.endpoint, userId }).select('_id').lean();
    // Unknown endpoint (or someone else's) -> match nothing rather than ignoring the filter.
    filter.endpoint = endpoint?._id ?? null;
  }
  return filter;
}

export async function listEvents(userId, query) {
  const filter = await buildFilter(userId, query);
  const sortDirection = query.sort === 'oldest' ? 1 : -1;
  const skip = (query.page - 1) * query.limit;

  // Counts per status for the same filters minus the status filter itself,
  // so the explorer's status tabs can show "Failed 12" next to each option.
  const { status: _ignored, ...filterWithoutStatus } = filter;

  // Run the page query, the total count and the status counts in parallel.
  const [items, total, statusRows] = await Promise.all([
    WebhookEvent.find(filter)
      .select(LIST_FIELDS)
      .sort({ receivedAt: sortDirection, _id: sortDirection })
      .skip(skip)
      .limit(query.limit)
      .populate('endpoint', 'endpointId name')
      .lean(),
    WebhookEvent.countDocuments(filter),
    WebhookEvent.aggregate([{ $match: filterWithoutStatus }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const statusCounts = { all: 0, success: 0, failed: 0, pending: 0, processing: 0 };
  for (const { _id, count } of statusRows) {
    statusCounts[_id] = count;
    statusCounts.all += count;
  }

  return {
    items: items.map(toEventSummary),
    statusCounts,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getEvent(userId, eventId) {
  const event = await WebhookEvent.findOne({ eventId, userId })
    .populate('endpoint', 'endpointId name')
    .lean();
  if (!event) throw ApiError.notFound('Event not found');
  return event;
}

export async function listEventTypes(userId) {
  const types = await WebhookEvent.distinct('eventType', { userId });
  return types.sort();
}
