import { ZodError } from 'zod';
import mongoose from 'mongoose';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';

/** 404 for any /api route that did not match. */
export function notFoundHandler(req, res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

/**
 * The single place where errors become HTTP responses.
 * Express recognises error middleware by its 4 arguments. In Express 5,
 * errors thrown (or promises rejected) inside async route handlers are
 * forwarded here automatically, so controllers don't need try/catch.
 *
 * Known errors get a precise status and message. Anything unexpected is
 * logged in full on the server but returned as a generic 500, so we never
 * leak stack traces or internal details to clients.
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const { status, code, message, details } = normaliseError(err);

  if (status >= 500 && !env.isTest) {
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  }

  res.status(status).json({
    success: false,
    error: { code, message, ...(details ? { details } : {}) },
  });
}

function normaliseError(err) {
  if (err instanceof ApiError) {
    return { status: err.status, code: err.code, message: err.message, details: err.details };
  }

  if (err instanceof ZodError) {
    return {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: err.issues[0]?.message || 'Invalid request',
      details: err.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })),
    };
  }

  // Errors raised by Express's body parsers.
  if (err.type === 'entity.too.large') {
    return { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' };
  }
  if (err.type === 'entity.parse.failed') {
    return { status: 400, code: 'INVALID_JSON', message: 'Request body is not valid JSON' };
  }

  if (err instanceof mongoose.Error.ValidationError) {
    return {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: Object.values(err.errors)[0]?.message || 'Invalid data',
    };
  }
  if (err instanceof mongoose.Error.CastError) {
    return { status: 400, code: 'INVALID_ID', message: `Invalid value for ${err.path}` };
  }
  if (err.code === 11000) {
    return { status: 409, code: 'DUPLICATE', message: 'A record with this value already exists' };
  }

  return { status: 500, code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' };
}
