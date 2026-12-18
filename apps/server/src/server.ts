import { env } from './config/env.js';
import { checkDatabaseConnection, disconnectDatabase } from './config/prisma.js';
import { createApp } from './app.js';
import { logger } from './utils/logger.js';

const app = createApp();

const server = app.listen(env.PORT, async () => {
  logger.info(`Syncode backend server listening on http://localhost:${env.PORT}`);
  const dbReady = await checkDatabaseConnection();
  if (dbReady) {
    logger.info('PostgreSQL database connection verified.');
  } else {
    logger.warn(
      'PostgreSQL is currently unreachable. /health will report degraded (503) until database is available.'
    );
  }
});

server.on('error', (err: NodeJS.ErrnoException) => {
  logger.error('Failed to start Syncode backend server', {
    code: err.code ?? 'SERVER_START_ERROR',
    port: env.PORT,
    message: err.message,
  });
  process.exit(1);
});

async function shutdown(signal: string): Promise<void> {
  logger.info(`Received ${signal}, shutting down Syncode server...`);
  server.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
