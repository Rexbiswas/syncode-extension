import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

export const app = createApp();

export async function resetDatabase(): Promise<void> {
  await prisma.$transaction([
    prisma.invitation.deleteMany(),
    prisma.membership.deleteMany(),
    prisma.room.deleteMany(),
    prisma.session.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}

export async function registerTestUser(overrides?: {
  username?: string;
  email?: string;
  password?: string;
  displayName?: string;
}) {
  const suffix = Math.random().toString(36).slice(2, 8);
  const payload = {
    username: overrides?.username ?? `user_${suffix}`,
    email: overrides?.email ?? `user_${suffix}@example.com`,
    password: overrides?.password ?? 'StrongPass123!',
    displayName: overrides?.displayName ?? `User ${suffix}`,
  };

  const res = await request(app).post('/api/auth/register').send(payload);
  return {
    res,
    payload,
    token: res.body.sessionToken as string,
    user: res.body.user as { id: string; username: string; email: string; displayName: string },
  };
}
