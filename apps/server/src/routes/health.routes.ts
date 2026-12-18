import { Router } from 'express';
import { prisma } from '../config/prisma.js';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.status(200).json({
    status: 'ok',
    service: 'syncode-server',
    database: 'connected',
    timestamp: new Date().toISOString(),
  });
});
