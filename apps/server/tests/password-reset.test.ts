import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { EmailService } from '../src/services/email.service.js';
import { hashToken } from '../src/utils/crypto.js';
import { app, registerTestUser, resetDatabase } from './helpers.js';

describe('Forgot Password & Reset Password API', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('returns generic response for unknown email and rejects invalid email format', async () => {
    const unknownRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'nobody@example.com' });
    expect(unknownRes.status).toBe(200);
    expect(unknownRes.body.message).toContain('If an account exists');

    const invalidRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'not-an-email' });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.errors[0].field).toBe('email');
  });

  it('propagates email delivery failure cleanly without crashing', async () => {
    await registerTestUser({ email: 'failmail@example.com' });
    vi.spyOn(EmailService, 'sendPasswordResetEmail').mockRejectedValueOnce(
      new Error('SMTP connection refused')
    );

    const res = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'failmail@example.com' });
    expect(res.status).toBe(500);
  });

  it('completes full password reset flow, revokes old sessions, and rejects old password & reused/expired/invalid tokens', async () => {
    const { user, token: oldSessionToken } = await registerTestUser({
      username: 'reset_user',
      email: 'reset@example.com',
      password: 'OldPassword123!',
    });

    let capturedResetUrl = '';
    const emailSpy = vi
      .spyOn(EmailService, 'sendPasswordResetEmail')
      .mockImplementation(async (_to, resetUrl) => {
        capturedResetUrl = resetUrl;
      });

    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'reset@example.com' });
    expect(forgotRes.status).toBe(200);
    expect(emailSpy).toHaveBeenCalledTimes(1);

    const rawResetToken = decodeURIComponent(capturedResetUrl.split('token=')[1]);
    expect(rawResetToken.length).toBeGreaterThan(20);

    // Verify raw token is NOT stored in DB (only hash)
    const dbRecord = await prisma.passwordReset.findFirst({ where: { userId: user.id } });
    expect(dbRecord).not.toBeNull();
    expect(dbRecord!.tokenHash).toBe(hashToken(rawResetToken));
    expect(dbRecord!.tokenHash).not.toBe(rawResetToken);

    // Reset page renders 200 for valid token
    const pageRes = await request(app).get(`/reset-password?token=${encodeURIComponent(rawResetToken)}`);
    expect(pageRes.status).toBe(200);
    expect(pageRes.text).toContain('Reset your password');

    // Weak password rejected
    const weakReset = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: rawResetToken, password: 'weak' });
    expect(weakReset.status).toBe(400);
    expect(weakReset.body.errors[0].field).toBe('password');

    // Incorrect token rejected
    const badToken = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: 'completely-invalid-token', password: 'NewPassword123!' });
    expect(badToken.status).toBe(400);

    // Valid reset succeeds
    const resetRes = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: rawResetToken, password: 'NewPassword123!' });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.reset).toBe(true);

    // Already-used token rejected
    const reuseRes = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: rawResetToken, password: 'AnotherPassword123!' });
    expect(reuseRes.status).toBe(400);

    // Old session revoked
    const oldSessionRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${oldSessionToken}`);
    expect(oldSessionRes.status).toBe(401);

    // Old password rejected, new password accepted
    const oldLogin = await request(app).post('/api/auth/login').send({
      identifier: 'reset_user',
      password: 'OldPassword123!',
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post('/api/auth/login').send({
      identifier: 'reset_user',
      password: 'NewPassword123!',
    });
    expect(newLogin.status).toBe(200);

    // Expired token rejected
    await request(app).post('/api/auth/forgot-password').send({ email: 'reset@example.com' });
    const expiredToken = decodeURIComponent(capturedResetUrl.split('token=')[1]);
    await prisma.passwordReset.update({
      where: { tokenHash: hashToken(expiredToken) },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const expiredReset = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: expiredToken, password: 'ExpiredTryPassword123!' });
    expect(expiredReset.status).toBe(400);
  });
});
