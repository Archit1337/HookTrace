// Runs before each test file is loaded, so src/config/env.js sees these values.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://placeholder/overridden-in-tests';
process.env.JWT_SECRET = 'test-jwt-secret-that-is-long-enough-for-tests-123456';
process.env.ENCRYPTION_KEY = '0'.repeat(64);
process.env.SIMULATED_LATENCY_MS = '0';
process.env.MAX_ATTEMPTS_PER_EVENT = '4';
process.env.WEBHOOK_MAX_BYTES = '2048';
