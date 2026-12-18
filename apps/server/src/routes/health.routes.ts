import { Router } from 'express';
import { checkDatabaseConnection } from '../config/prisma.js';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  const dbConnected = await checkDatabaseConnection();

  if (!dbConnected) {
    res.status(503).json({
      status: 'degraded',
      api: 'online',
      database: 'unavailable',
      service: 'syncode-server',
      timestamp: new Date().toISOString(),
    });
    return;
  }

  res.status(200).json({
    status: 'ok',
    api: 'online',
    database: 'connected',
    service: 'syncode-server',
    timestamp: new Date().toISOString(),
  });
});
