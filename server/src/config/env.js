/**
 * Centralised, validated configuration.
 *
 * Every other module imports settings from here instead of reading
 * process.env directly. That gives us one place to set defaults and one
 * place that fails fast (at startup) if a required secret is missing.
 */

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProduction = NODE_ENV === 'production';
const isTest = NODE_ENV === 'test';

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const env = {
  NODE_ENV,
  isProduction,
  isTest,
  PORT: Number(process.env.PORT) || 5000,
  MONGODB_URI: required('MONGODB_URI'),
  JWT_SECRET: required('JWT_SECRET'),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  // 32-byte key as 64 hex characters, used for AES-256-GCM encryption of signing secrets.
  ENCRYPTION_KEY: required('ENCRYPTION_KEY'),
  // Comma-separated list of origins allowed to call the API from a browser (dev only;
  // in production the React app is served by Express from the same origin).
  CLIENT_ORIGINS: (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  // Public base URL shown to users for their webhook endpoints, e.g. https://hooktrace.onrender.com
  PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL || '',
  WEBHOOK_MAX_BYTES: Number(process.env.WEBHOOK_MAX_BYTES) || 256 * 1024,
  // Upper bound (ms) for the random delay added by the simulated processor. 0 disables it.
  SIMULATED_LATENCY_MS: process.env.SIMULATED_LATENCY_MS !== undefined
    ? Number(process.env.SIMULATED_LATENCY_MS)
    : 250,
  MAX_ATTEMPTS_PER_EVENT: Number(process.env.MAX_ATTEMPTS_PER_EVENT) || 10,
  // Longest a single processing attempt may run before it is recorded as failed (504). 0 disables it.
  PROCESSING_TIMEOUT_MS: process.env.PROCESSING_TIMEOUT_MS !== undefined
    ? Number(process.env.PROCESSING_TIMEOUT_MS)
    : 30_000,
  // How often the background sweep re-runs events stuck in pending/processing.
  RECOVERY_INTERVAL_MS: Number(process.env.RECOVERY_INTERVAL_MS) || 5 * 60_000,
  TRUST_PROXY: process.env.TRUST_PROXY === 'true',
};

if (!/^[0-9a-fA-F]{64}$/.test(env.ENCRYPTION_KEY)) {
  throw new Error('ENCRYPTION_KEY must be 64 hex characters (32 bytes).');
}

if (isProduction && env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters in production.');
}

export default env;
