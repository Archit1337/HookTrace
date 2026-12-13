import mongoose from 'mongoose';

export const EVENT_STATUSES = ['pending', 'processing', 'success', 'failed'];
export const ATTEMPT_TYPES = ['initial', 'replay', 'recovery'];

/*
 * Design decision: attempts are EMBEDDED in the event document.
 *
 * + One read returns the event and its full history (the details page needs both).
 * + Appending an attempt and updating the event's status is ONE atomic write.
 * + Attempts are never queried on their own, so a separate collection buys little.
 * - Embedded arrays must stay bounded (MongoDB documents max out at 16 MB),
 *   so we cap attempts per event (MAX_ATTEMPTS_PER_EVENT, default 10).
 * A separate "attempts" collection would be the better choice if attempts were
 * unbounded (e.g. automatic retries forever) or needed cross-event querying.
 */
const attemptSchema = new mongoose.Schema(
  {
    attemptNumber: { type: Number, required: true, min: 1 },
    type: { type: String, enum: ATTEMPT_TYPES, required: true },
    status: { type: String, enum: ['success', 'failed'], required: true },
    startedAt: { type: Date, required: true },
    completedAt: { type: Date, required: true },
    durationMs: { type: Number, required: true, min: 0 },
    responseStatus: { type: Number, required: true },
    responseBody: { type: mongoose.Schema.Types.Mixed, default: null },
    errorMessage: { type: String, default: null },
  },
  { _id: false },
);

const webhookEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true }, // public id, e.g. "evt_..."
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    endpoint: { type: mongoose.Schema.Types.ObjectId, ref: 'Endpoint', required: true },
    eventType: { type: String, required: true, trim: true, maxlength: 120 },

    // ----- what we received -----
    method: { type: String, required: true },
    headers: { type: mongoose.Schema.Types.Mixed, default: {} },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    sizeBytes: { type: Number, required: true },
    sourceIp: { type: String, default: null },
    // null = endpoint has no secret configured, true = signature checked and valid.
    signatureVerified: { type: Boolean, default: null },
    receivedAt: { type: Date, required: true, default: Date.now },

    // ----- current processing state (mirrors the latest attempt) -----
    status: { type: String, enum: EVENT_STATUSES, default: 'pending' },
    processedAt: { type: Date, default: null },
    responseStatus: { type: Number, default: null },
    responseBody: { type: mongoose.Schema.Types.Mixed, default: null },
    errorMessage: { type: String, default: null },
    durationMs: { type: Number, default: null },

    // ----- full history; never overwritten, only appended to -----
    attempts: { type: [attemptSchema], default: [] },
    attemptCount: { type: Number, default: 0 },

    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);

/*
 * Compound indexes matching our real query patterns. Every list query is
 * scoped to one user (data isolation) and sorted by newest first, so userId
 * comes first and receivedAt last in each index.
 */
webhookEventSchema.index({ userId: 1, receivedAt: -1 });
webhookEventSchema.index({ userId: 1, status: 1, receivedAt: -1 });
webhookEventSchema.index({ userId: 1, endpoint: 1, receivedAt: -1 });
webhookEventSchema.index({ userId: 1, eventType: 1, receivedAt: -1 });
// Used by the startup recovery sweep to find events stuck mid-processing.
webhookEventSchema.index({ status: 1, updatedAt: 1 });

export default mongoose.model('WebhookEvent', webhookEventSchema);
