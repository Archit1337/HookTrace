import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import env from '../config/env.js';

/*
 * Rate limits use an in-memory store, which is fine for a single server
 * instance. With several instances behind a load balancer we would use a
 * shared store (e.g. Redis) so limits apply across all of them.
 */

const common = {
  standardHeaders: 'draft-8', // send RateLimit headers so clients know their budget
  legacyHeaders: false,
  skip: () => env.isTest, // keep automated tests deterministic
  handler: (req, res, next, options) =>
    res.status(options.statusCode).json({
      success: false,
      error: { code: 'RATE_LIMITED', message: 'Too many requests. Please slow down.' },
    }),
};

// Login/register: small budget to slow down password guessing.
export const authLimiter = rateLimit({ ...common, windowMs: 15 * 60 * 1000, limit: 30 });

// Public ingestion: keyed per IP + endpoint so one noisy sender can't block others.
export const webhookLimiter = rateLimit({
  ...common,
  windowMs: 60 * 1000,
  limit: 300,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}:${req.params.endpointId}`,
});

// Everything else under /api.
export const apiLimiter = rateLimit({ ...common, windowMs: 60 * 1000, limit: 600 });
