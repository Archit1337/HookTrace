import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import env from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimiters.js';
import { apiRouter, webhookRouter } from './routes/index.js';

/**
 * Builds the Express app without starting it. Keeping this separate from
 * server.js lets the tests import the app and send requests with Supertest
 * without opening a real network port.
 */
export function createApp() {
  const app = express();

  // Behind a reverse proxy (Render, Railway, Nginx) req.ip would otherwise be the proxy's IP.
  if (env.TRUST_PROXY) app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // --- global middleware: runs for every request, in this order ---
  app.use(helmet()); // secure HTTP headers (CSP, no-sniff, frame protection, ...)
  app.use(
    cors({
      // Webhook senders are servers, so CORS doesn't affect them. This only
      // controls which *browser* origins may call the API with cookies.
      origin: env.CLIENT_ORIGINS,
      credentials: true,
    }),
  );
  if (!env.isTest) app.use(morgan(env.isProduction ? 'combined' : 'dev')); // logs method/url/status, never bodies
  app.use(cookieParser());

  // Webhook ingestion first: it needs the raw request body, so it must run
  // before express.json() consumes and parses the stream.
  app.use('/api/webhooks', webhookRouter);

  app.use(express.json({ limit: '100kb' }));
  app.use('/api', apiLimiter, apiRouter);
  app.use('/api', notFoundHandler);

  // In production, Express also serves the built React app (same origin =
  // simple cookies, no CORS). Any non-API route returns index.html so React
  // Router can handle client-side routes like /events/evt_123.
  const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
  if (env.isProduction && fs.existsSync(clientDist)) {
    app.use(express.static(clientDist, { maxAge: '1h', index: false }));
    app.get('/{*splat}', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
