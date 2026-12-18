import request from 'supertest';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { app } from './helpers.js';

describe('Health Endpoint & Database Unavailability Handling', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('returns 200 ok with database connected when PostgreSQL is reachable', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.api).toBe('online');
    expect(res.body.database).toBe('connected');
  });

  it('returns 503 degraded when PostgreSQL is unavailable', async () => {
    vi.spyOn(prisma, '$queryRaw').mockRejectedValueOnce(
      new Error("Can't reach database server at localhost:5432")
    );

    const res = await request(app).get('/health');
    expect(res.status).toBe(503);
    expect(res.body.status).toBe('degraded');
    expect(res.body.api).toBe('online');
    expect(res.body.database).toBe('unavailable');
  });

  it('returns 503 DATABASE_UNAVAILABLE from auth middleware without leaking Prisma details', async () => {
    const dbErr = Object.assign(
      new Error("Invalid `prisma.session.findUnique()` invocation: Can't reach database server at localhost:5432"),
      { name: 'PrismaClientInitializationError', errorCode: 'P1001' }
    );
    vi.spyOn(prisma.session, 'findUnique').mockRejectedValueOnce(dbErr);

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer some-opaque-token');

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('DATABASE_UNAVAILABLE');
    expect(res.body.error.message).not.toContain('prisma.session.findUnique');
    expect(res.body.error.message).not.toContain('localhost:5432');
  });
});
