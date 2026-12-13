import express, { Router } from 'express';
import mongoose from 'mongoose';
import env from '../config/env.js';
import * as auth from '../controllers/auth.controller.js';
import * as demo from '../controllers/demo.controller.js';
import * as endpoints from '../controllers/endpoint.controller.js';
import * as events from '../controllers/event.controller.js';
import * as webhooks from '../controllers/webhook.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter, webhookLimiter } from '../middleware/rateLimiters.js';
import { validate } from '../middleware/validate.js';
import ApiError from '../utils/ApiError.js';
import * as schemas from '../validators/schemas.js';

/*
 * Routes only declare: URL + HTTP method -> middleware chain -> controller.
 * Reading a route line left to right tells you exactly what runs, in order.
 */

// ---------- public webhook ingestion ----------
// Mounted BEFORE the global JSON parser (see app.js) because we need the raw bytes.
export const webhookRouter = Router();
webhookRouter.post(
  '/:endpointId',
  webhookLimiter,
  express.raw({ type: () => true, limit: env.WEBHOOK_MAX_BYTES }),
  webhooks.receive,
);
webhookRouter.all('/:endpointId', () => {
  throw new ApiError(405, 'METHOD_NOT_ALLOWED', 'Webhook endpoints only accept POST requests');
});

// ---------- authenticated JSON API ----------
export const apiRouter = Router();

apiRouter.get('/health', (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  res.status(dbConnected ? 200 : 503).json({
    success: dbConnected,
    data: { status: dbConnected ? 'ok' : 'degraded', database: dbConnected ? 'connected' : 'disconnected', uptimeSeconds: Math.round(process.uptime()) },
  });
});

// Auth
apiRouter.post('/auth/register', authLimiter, validate(schemas.registerSchema), auth.register);
apiRouter.post('/auth/login', authLimiter, validate(schemas.loginSchema), auth.login);
apiRouter.post('/auth/logout', auth.logout);
apiRouter.get('/auth/me', requireAuth, auth.me);
apiRouter.patch('/auth/profile', requireAuth, validate(schemas.updateProfileSchema), auth.updateProfile);
apiRouter.post('/auth/change-password', requireAuth, authLimiter, validate(schemas.changePasswordSchema), auth.changePassword);

// Endpoints
const byEndpointId = validate(schemas.endpointIdParam, 'params');
apiRouter.post('/endpoints', requireAuth, validate(schemas.createEndpointSchema), endpoints.create);
apiRouter.get('/endpoints', requireAuth, endpoints.list);
apiRouter.get('/endpoints/:id', requireAuth, byEndpointId, endpoints.getOne);
apiRouter.patch('/endpoints/:id', requireAuth, byEndpointId, validate(schemas.updateEndpointSchema), endpoints.update);
apiRouter.delete('/endpoints/:id', requireAuth, byEndpointId, endpoints.remove);
apiRouter.post('/endpoints/:id/rotate-secret', requireAuth, byEndpointId, endpoints.rotateSecret);
apiRouter.delete('/endpoints/:id/secret', requireAuth, byEndpointId, endpoints.removeSecret);

// Events (static paths like /stats must come before /:id)
const byEventId = validate(schemas.eventIdParam, 'params');
apiRouter.get('/events', requireAuth, validate(schemas.listEventsSchema, 'query'), events.list);
apiRouter.get('/events/stats', requireAuth, validate(schemas.statsQuerySchema, 'query'), events.stats);
apiRouter.get('/events/types', requireAuth, events.eventTypes);
apiRouter.get('/events/:id', requireAuth, byEventId, events.getOne);
apiRouter.get('/events/:id/attempts', requireAuth, byEventId, events.attempts);
apiRouter.post('/events/:id/replay', requireAuth, byEventId, events.replay);

// Demo data
apiRouter.post('/demo/seed', requireAuth, demo.seed);
apiRouter.delete('/demo', requireAuth, demo.clear);
