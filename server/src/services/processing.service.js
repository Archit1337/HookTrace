import env from '../config/env.js';
import Endpoint from '../models/Endpoint.js';
import WebhookEvent from '../models/WebhookEvent.js';
import ApiError from '../utils/ApiError.js';
import { processWebhook } from './processor.service.js';

/*
 * Event lifecycle
 * ---------------
 *   pending ──claim──> processing ──attempt──> success
 *                                        └──> failed ──replay(claim)──> processing ──> ...
 *
 * "Claiming" is an atomic findOneAndUpdate that only matches when the event is
 * in the expected state. If two replay requests arrive at the same time, only
 * one of them can flip failed -> processing; the other matches nothing and is
 * rejected. This prevents duplicate concurrent processing without locks.
 */

/** Raised when one processing attempt takes longer than PROCESSING_TIMEOUT_MS. */
export class ProcessingTimeoutError extends Error {
  constructor(ms) {
    super(`Processing timed out after ${ms} ms`);
    this.name = 'ProcessingTimeoutError';
  }
}

/**
 * Resolves or rejects like `promise`, but rejects with ProcessingTimeoutError
 * if it hasn't settled within `ms`. The timer is always cleared afterwards,
 * so a fast attempt doesn't leave a 30-second timer running. ms <= 0 disables it.
 *
 * Note: JavaScript can't cancel the slow promise itself; its late result is
 * simply ignored because the attempt has already been recorded as failed.
 */
export function withTimeout(promise, ms) {
  if (!(ms > 0)) return promise;
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new ProcessingTimeoutError(ms)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Runs one processing attempt on an event that has already been claimed
 * (status = processing) and stores the result. The attempt is APPENDED to
 * the history with $push; earlier attempts are never modified.
 */
async function runAttempt(event, type) {
  const endpoint = await Endpoint.findById(event.endpoint).lean();
  const attemptNumber = event.attemptCount + 1;
  const startedAt = new Date();

  let result;
  try {
    result = await withTimeout(processWebhook(event, endpoint, attemptNumber), env.PROCESSING_TIMEOUT_MS);
    // A handler must return { status: 'success' | 'failed', responseStatus }. Anything else
    // would be saved as an invalid attempt and leave the event stuck in "processing".
    if (!['success', 'failed'].includes(result?.status) || !Number.isInteger(result?.responseStatus)) {
      throw new Error('Handler returned an invalid result');
    }
  } catch (err) {
    if (err instanceof ProcessingTimeoutError) {
      // A hung handler becomes a normal failed attempt, so the event can be replayed.
      result = { status: 'failed', responseStatus: 504, responseBody: { error: err.message }, errorMessage: err.message };
    } else {
      // A bug in a handler must not leave the event stuck in "processing".
      console.error(`[processing] unexpected error for ${event.eventId}`, err);
      result = {
        status: 'failed',
        responseStatus: 500,
        responseBody: { error: 'Internal processing error' },
        errorMessage: 'Internal processing error',
      };
    }
  }

  const completedAt = new Date();
  const attempt = {
    attemptNumber,
    type,
    status: result.status,
    startedAt,
    completedAt,
    durationMs: completedAt - startedAt,
    responseStatus: result.responseStatus,
    responseBody: result.responseBody,
    errorMessage: result.errorMessage,
  };

  // One atomic write: append history + update the "current state" fields.
  return WebhookEvent.findByIdAndUpdate(
    event._id,
    {
      $push: { attempts: attempt },
      $inc: { attemptCount: 1 },
      $set: {
        status: result.status,
        processedAt: completedAt,
        responseStatus: result.responseStatus,
        responseBody: result.responseBody,
        errorMessage: result.errorMessage,
        durationMs: attempt.durationMs,
      },
    },
    { returnDocument: 'after' },
  );
}

/** First processing of a freshly received event. Called right after ingestion. */
export async function processNewEvent(eventObjectId) {
  const claimed = await WebhookEvent.findOneAndUpdate(
    { _id: eventObjectId, status: 'pending' },
    { $set: { status: 'processing' } },
    { returnDocument: 'after' },
  );
  if (!claimed) return null; // already being processed by someone else
  return runAttempt(claimed, 'initial');
}

/**
 * Replays a failed event using its ORIGINAL payload and headers.
 * Only the owner can replay, only failed events are eligible, and the
 * number of attempts is capped.
 */
export async function replayEvent(userId, eventId) {
  const claimed = await WebhookEvent.findOneAndUpdate(
    {
      eventId,
      userId,
      status: 'failed',
      attemptCount: { $lt: env.MAX_ATTEMPTS_PER_EVENT },
    },
    { $set: { status: 'processing' } },
    { returnDocument: 'after' },
  );

  if (!claimed) {
    // Work out *why* the claim failed so the client gets a useful error.
    const existing = await WebhookEvent.findOne({ eventId, userId }).select('status attemptCount').lean();
    if (!existing) throw ApiError.notFound('Event not found');
    if (existing.status === 'processing' || existing.status === 'pending') {
      throw ApiError.conflict('This event is already being processed', 'REPLAY_IN_PROGRESS');
    }
    if (existing.status === 'success') {
      throw ApiError.conflict('Only failed events can be replayed', 'NOT_REPLAYABLE');
    }
    throw ApiError.conflict(
      `Replay limit reached (${env.MAX_ATTEMPTS_PER_EVENT} attempts)`,
      'MAX_ATTEMPTS_REACHED',
    );
  }

  return runAttempt(claimed, 'replay');
}

/**
 * Startup recovery: if the server crashed after saving an event but before
 * finishing processing, the event would stay pending/processing forever.
 * On boot we pick up anything stuck for more than a minute.
 */
export async function recoverStuckEvents({ olderThanMs = 60_000 } = {}) {
  const cutoff = new Date(Date.now() - olderThanMs);
  const stuck = await WebhookEvent.find({
    status: { $in: ['pending', 'processing'] },
    updatedAt: { $lt: cutoff },
  })
    .select('_id')
    .limit(500)
    .lean();

  let recovered = 0;
  for (const { _id } of stuck) {
    const claimed = await WebhookEvent.findOneAndUpdate(
      { _id, status: { $in: ['pending', 'processing'] }, updatedAt: { $lt: cutoff } },
      { $set: { status: 'processing' } },
      { returnDocument: 'after' },
    );
    if (claimed) {
      await runAttempt(claimed, 'recovery');
      recovered += 1;
    }
  }
  return recovered;
}

/**
 * Runs recoverStuckEvents() every `intervalMs` while the server is up, not only
 * at startup. A run is skipped if the previous one is still going, and the
 * timer is unref()'d so it never keeps the process alive. Returns a stop function.
 */
export function startRecoverySweep({ intervalMs = env.RECOVERY_INTERVAL_MS, log = console.log } = {}) {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const recovered = await recoverStuckEvents();
      if (recovered > 0) log(`[recovery] recovered ${recovered} stuck event(s)`);
    } catch (err) {
      console.error('[recovery] sweep failed:', err.message);
    } finally {
      running = false;
    }
  }, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
