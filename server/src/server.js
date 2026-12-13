import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import env from './config/env.js';
import { recoverStuckEvents, startRecoverySweep } from './services/processing.service.js';

/**
 * Entry point: connect to MongoDB, recover interrupted work, start listening,
 * and shut down cleanly on SIGINT/SIGTERM (Ctrl+C locally, or the host stopping us).
 */
async function start() {
  await connectDatabase();

  const recovered = await recoverStuckEvents();
  if (recovered > 0) console.log(`[startup] recovered ${recovered} interrupted event(s)`);
  // Keep sweeping while running, so an event stuck mid-run doesn't wait for a restart.
  const stopRecoverySweep = startRecoverySweep();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`[server] HookTrace API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = (signal) => {
    console.log(`[server] ${signal} received, shutting down...`);
    stopRecoverySweep();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
    // Force exit if connections don't close in time.
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  console.error('[server] failed to start:', err.message);
  process.exit(1);
});
