import Endpoint from '../models/Endpoint.js';
import WebhookEvent from '../models/WebhookEvent.js';
import ApiError from '../utils/ApiError.js';
import { encrypt } from '../utils/crypto.js';
import { newEndpointId, newSigningSecret } from '../utils/ids.js';

/** Shape returned to clients. Never includes the (encrypted) secret. */
export function toEndpointDTO(endpoint, baseUrl, stats = {}) {
  return {
    id: endpoint.endpointId,
    name: endpoint.name,
    description: endpoint.description,
    url: `${baseUrl}/api/webhooks/${endpoint.endpointId}`,
    isActive: endpoint.isActive,
    hasSigningSecret: endpoint.hasSigningSecret,
    simulation: {
      failureMode: endpoint.simulation?.failureMode ?? 'none',
      failureRate: endpoint.simulation?.failureRate ?? 0.3,
    },
    isDemo: endpoint.isDemo,
    createdAt: endpoint.createdAt,
    updatedAt: endpoint.updatedAt,
    stats: {
      total: stats.total ?? 0,
      failed: stats.failed ?? 0,
      lastEventAt: stats.lastEventAt ?? null,
    },
    // Hourly event counts for the last 24 hours (only included in list responses).
    ...(stats.activity ? { activity: stats.activity } : {}),
  };
}

/** Every lookup includes userId: a user can never load another user's endpoint. */
export async function findOwnedEndpoint(userId, endpointId) {
  const endpoint = await Endpoint.findOne({ endpointId, userId });
  if (!endpoint) throw ApiError.notFound('Endpoint not found');
  return endpoint;
}

export async function createEndpoint(userId, input) {
  const plainSecret = input.generateSecret ? newSigningSecret() : null;
  const endpoint = await Endpoint.create({
    userId,
    endpointId: newEndpointId(),
    name: input.name,
    description: input.description,
    signingSecret: plainSecret ? encrypt(plainSecret) : null,
    hasSigningSecret: Boolean(plainSecret),
    ...(input.simulation ? { simulation: input.simulation } : {}),
  });
  // The plain secret is returned exactly once, at creation time.
  return { endpoint, plainSecret };
}

/** Lists a user's endpoints with per-endpoint counts computed from real events. */
export async function listEndpoints(userId) {
  const endpoints = await Endpoint.find({ userId }).sort({ createdAt: -1 }).lean();
  const stats = await WebhookEvent.aggregate([
    { $match: { userId } },
    {
      $group: {
        _id: '$endpoint',
        total: { $sum: 1 },
        failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
        lastEventAt: { $max: '$receivedAt' },
      },
    },
  ]);
  const statsById = new Map(stats.map((s) => [s._id.toString(), s]));
  const activityById = await hourlyActivity(userId);
  return endpoints.map((endpoint) => {
    const id = endpoint._id.toString();
    return { endpoint, stats: { ...statsById.get(id), activity: activityById.get(id) ?? emptyActivity() } };
  });
}

const HOUR = 60 * 60 * 1000;
const emptyActivity = () => Array.from({ length: 24 }, () => ({ total: 0, failed: 0 }));

/** Events per endpoint per hour over the last 24 hours (for the sparklines on the endpoint cards). */
async function hourlyActivity(userId) {
  const currentHour = Math.floor(Date.now() / HOUR) * HOUR;
  const start = new Date(currentHour - 23 * HOUR);
  const rows = await WebhookEvent.aggregate([
    { $match: { userId, receivedAt: { $gte: start } } },
    {
      $group: {
        _id: { endpoint: '$endpoint', hour: { $dateTrunc: { date: '$receivedAt', unit: 'hour' } } },
        total: { $sum: 1 },
        failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
      },
    },
  ]);
  const byEndpoint = new Map();
  for (const { _id, total, failed } of rows) {
    const key = _id.endpoint.toString();
    if (!byEndpoint.has(key)) byEndpoint.set(key, emptyActivity());
    const index = Math.round((new Date(_id.hour).getTime() - start.getTime()) / HOUR);
    if (index >= 0 && index < 24) byEndpoint.get(key)[index] = { total, failed };
  }
  return byEndpoint;
}

export async function getEndpointStats(endpoint) {
  const [stats] = await WebhookEvent.aggregate([
    { $match: { endpoint: endpoint._id } },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
        lastEventAt: { $max: '$receivedAt' },
      },
    },
  ]);
  return stats ?? {};
}

export async function updateEndpoint(userId, endpointId, changes) {
  const endpoint = await findOwnedEndpoint(userId, endpointId);
  if (changes.name !== undefined) endpoint.name = changes.name;
  if (changes.description !== undefined) endpoint.description = changes.description;
  if (changes.isActive !== undefined) endpoint.isActive = changes.isActive;
  if (changes.simulation) {
    endpoint.simulation.failureMode = changes.simulation.failureMode;
    if (changes.simulation.failureRate !== undefined) {
      endpoint.simulation.failureRate = changes.simulation.failureRate;
    }
  }
  await endpoint.save();
  return endpoint;
}

export async function rotateSecret(userId, endpointId) {
  const endpoint = await findOwnedEndpoint(userId, endpointId);
  const plainSecret = newSigningSecret();
  endpoint.signingSecret = encrypt(plainSecret);
  endpoint.hasSigningSecret = true;
  await endpoint.save();
  return { endpoint, plainSecret };
}

export async function removeSecret(userId, endpointId) {
  const endpoint = await findOwnedEndpoint(userId, endpointId);
  endpoint.signingSecret = null;
  endpoint.hasSigningSecret = false;
  await endpoint.save();
  return endpoint;
}

/** Deleting an endpoint also deletes its events, so no orphaned data remains. */
export async function deleteEndpoint(userId, endpointId) {
  const endpoint = await findOwnedEndpoint(userId, endpointId);
  const { deletedCount } = await WebhookEvent.deleteMany({ endpoint: endpoint._id, userId });
  await endpoint.deleteOne();
  return { deletedEvents: deletedCount };
}
