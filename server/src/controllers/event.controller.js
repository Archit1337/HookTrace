import * as eventService from '../services/event.service.js';
import { replayEvent } from '../services/processing.service.js';
import { getDashboardStats } from '../services/stats.service.js';

export async function list(req, res) {
  const result = await eventService.listEvents(req.user._id, req.validated.query);
  res.json({ success: true, data: result });
}

export async function getOne(req, res) {
  const event = await eventService.getEvent(req.user._id, req.validated.params.id);
  res.json({ success: true, data: { event: eventService.toEventDetails(event) } });
}

export async function attempts(req, res) {
  const event = await eventService.getEvent(req.user._id, req.validated.params.id);
  res.json({ success: true, data: { eventId: event.eventId, attempts: event.attempts } });
}

export async function replay(req, res) {
  await replayEvent(req.user._id, req.validated.params.id);
  // Re-read with the endpoint populated so the response matches GET /events/:id.
  const event = await eventService.getEvent(req.user._id, req.validated.params.id);
  res.json({ success: true, data: { event: eventService.toEventDetails(event) } });
}

export async function stats(req, res) {
  const data = await getDashboardStats(req.user._id, req.validated.query.range);
  res.json({ success: true, data });
}

export async function eventTypes(req, res) {
  const types = await eventService.listEventTypes(req.user._id);
  res.json({ success: true, data: { eventTypes: types } });
}
