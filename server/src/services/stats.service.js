import WebhookEvent from '../models/WebhookEvent.js';
import { toEventSummary } from './event.service.js';

const RANGES = {
  '24h': { ms: 24 * 60 * 60 * 1000, unit: 'hour', buckets: 24 },
  '7d': { ms: 7 * 24 * 60 * 60 * 1000, unit: 'day', buckets: 7 },
  '30d': { ms: 30 * 24 * 60 * 60 * 1000, unit: 'day', buckets: 30 },
};

/** Start of the hour/day (UTC) for a date: matches MongoDB's $dateTrunc output. */
function truncate(date, unit) {
  const d = new Date(date);
  d.setUTCMinutes(0, 0, 0);
  if (unit === 'day') d.setUTCHours(0);
  return d;
}

/**
 * Every number on the dashboard comes from these aggregation pipelines over
 * the user's real events. Nothing is hardcoded.
 */
export async function getDashboardStats(userId, range = '7d') {
  const { ms, unit, buckets } = RANGES[range];
  const now = Date.now();
  const since = new Date(now - ms);
  const previousSince = new Date(now - 2 * ms);

  const [facets] = await WebhookEvent.aggregate([
    { $match: { userId } },
    {
      // $facet runs several sub-pipelines over the same input in one round trip.
      $facet: {
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        recovered: [
          { $match: { status: 'success', attemptCount: { $gt: 1 } } },
          { $count: 'count' },
        ],
        avgDuration: [
          { $match: { durationMs: { $ne: null } } },
          { $group: { _id: null, avg: { $avg: '$durationMs' } } },
        ],
        // Status counts for the selected window and the window before it, so the
        // UI can show "+12% vs previous 7 days" from real data.
        window: [
          { $match: { receivedAt: { $gte: since } } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ],
        previousWindow: [
          { $match: { receivedAt: { $gte: previousSince, $lt: since } } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ],
        // Processing-time percentiles for the window ($percentile needs MongoDB 7.0+).
        latency: [
          { $match: { receivedAt: { $gte: since }, durationMs: { $ne: null } } },
          {
            $group: {
              _id: null,
              p: { $percentile: { input: '$durationMs', p: [0.5, 0.95], method: 'approximate' } },
              avg: { $avg: '$durationMs' },
            },
          },
        ],
        timeline: [
          { $match: { receivedAt: { $gte: since } } },
          {
            $group: {
              _id: {
                bucket: { $dateTrunc: { date: '$receivedAt', unit } },
                status: '$status',
              },
              count: { $sum: 1 },
              durationSum: { $sum: { $ifNull: ['$durationMs', 0] } },
              durationCount: { $sum: { $cond: [{ $ne: [{ $ifNull: ['$durationMs', null] }, null] }, 1, 0] } },
            },
          },
        ],
        byEventType: [
          { $group: { _id: '$eventType', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 6 },
        ],
        byEndpoint: [
          {
            $group: {
              _id: '$endpoint',
              total: { $sum: 1 },
              failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
              lastEventAt: { $max: '$receivedAt' },
            },
          },
          { $sort: { total: -1 } },
          { $limit: 6 },
          { $lookup: { from: 'endpoints', localField: '_id', foreignField: '_id', as: 'endpoint' } },
          { $unwind: '$endpoint' },
          {
            $project: {
              _id: 0,
              id: '$endpoint.endpointId',
              name: '$endpoint.name',
              isActive: '$endpoint.isActive',
              total: 1,
              failed: 1,
              lastEventAt: 1,
            },
          },
        ],
      },
    },
  ]);

  const counts = { pending: 0, processing: 0, success: 0, failed: 0 };
  for (const { _id, count } of facets.byStatus) counts[_id] = count;
  const total = counts.pending + counts.processing + counts.success + counts.failed;
  const completed = counts.success + counts.failed;

  const [recentEvents, recentFailures] = await Promise.all([
    WebhookEvent.find({ userId })
      .sort({ receivedAt: -1 })
      .limit(8)
      .populate('endpoint', 'endpointId name')
      .lean(),
    WebhookEvent.find({ userId, status: 'failed' })
      .sort({ receivedAt: -1 })
      .limit(5)
      .populate('endpoint', 'endpointId name')
      .lean(),
  ]);

  const latency = facets.latency[0];
  return {
    range,
    window: { ...summarise(facets.window), p50Ms: latency ? Math.round(latency.p[0]) : null, p95Ms: latency ? Math.round(latency.p[1]) : null },
    previous: summarise(facets.previousWindow),
    totals: {
      total,
      success: counts.success,
      failed: counts.failed,
      // "pending" on the dashboard = not finished yet (waiting or mid-processing).
      pending: counts.pending + counts.processing,
      // Success rate only counts events that finished; in-flight ones are excluded.
      successRate: completed === 0 ? null : Number(((counts.success / completed) * 100).toFixed(1)),
      recoveredByReplay: facets.recovered[0]?.count ?? 0,
      avgDurationMs: facets.avgDuration[0] ? Math.round(facets.avgDuration[0].avg) : null,
    },
    timeline: buildTimeline(facets.timeline, unit, buckets),
    byEventType: facets.byEventType.map(({ _id, count }) => ({ eventType: _id, count })),
    byEndpoint: facets.byEndpoint,
    recentEvents: recentEvents.map(toEventSummary),
    recentFailures: recentFailures.map((event) => ({
      ...toEventSummary(event),
      errorMessage: event.errorMessage,
    })),
  };
}

/** Status counts -> { total, success, failed, pending, successRate }. */
function summarise(rows) {
  const counts = { pending: 0, processing: 0, success: 0, failed: 0 };
  for (const { _id, count } of rows) counts[_id] = count;
  const completed = counts.success + counts.failed;
  return {
    total: counts.pending + counts.processing + counts.success + counts.failed,
    success: counts.success,
    failed: counts.failed,
    pending: counts.pending + counts.processing,
    successRate: completed === 0 ? null : Number(((counts.success / completed) * 100).toFixed(1)),
  };
}

/** Turns sparse aggregation output into a continuous series (empty buckets = 0). */
function buildTimeline(rows, unit, bucketCount) {
  const step = unit === 'hour' ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  const end = truncate(new Date(), unit).getTime();
  const series = new Map();
  for (let i = bucketCount - 1; i >= 0; i -= 1) {
    const time = end - i * step;
    series.set(time, { bucket: new Date(time).toISOString(), success: 0, failed: 0, pending: 0, durationSum: 0, durationCount: 0 });
  }
  for (const { _id, count, durationSum, durationCount } of rows) {
    const point = series.get(new Date(_id.bucket).getTime());
    if (!point) continue;
    const key = _id.status === 'success' || _id.status === 'failed' ? _id.status : 'pending';
    point[key] += count;
    point.durationSum += durationSum;
    point.durationCount += durationCount;
  }
  // Average processing time per bucket (null when nothing was processed).
  return [...series.values()].map(({ durationSum, durationCount, ...point }) => ({
    ...point,
    avgDurationMs: durationCount ? Math.round(durationSum / durationCount) : null,
  }));
}
