import { ingestWebhook } from '../services/ingestion.service.js';
import { processNewEvent } from '../services/processing.service.js';

/**
 * POST /api/webhooks/:endpointId   (public: called by third-party services)
 *
 * Order matters here:
 *   1. validate + SAVE the event (ingestWebhook)
 *   2. respond 202 Accepted: "we have it, safely stored"
 *   3. process it in the background
 *
 * Providers expect a fast response and retry on timeouts. Acknowledging only
 * after the database write means we never say "received" for an event we could
 * lose. Processing after the response keeps the sender from waiting on our logic.
 */
export async function receive(req, res) {
  const event = await ingestWebhook({
    endpointId: req.params.endpointId,
    method: req.method,
    headers: req.headers, // Node lower-cases header names for us
    rawBody: req.body, // a Buffer: express.raw() keeps the exact bytes for signature checks
    sourceIp: req.ip,
  });

  res.status(202).json({
    success: true,
    data: { eventId: event.eventId, status: event.status, receivedAt: event.receivedAt },
  });

  // setImmediate runs after the response is handed to the network layer.
  // If the process dies before this finishes, the startup recovery sweep picks it up.
  setImmediate(() => {
    processNewEvent(event._id).catch((err) =>
      console.error(`[webhook] processing failed for ${event.eventId}`, err),
    );
  });
}
