import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { hashToken } from '../src/utils/crypto.js';
import { app, registerTestUser, resetDatabase } from './helpers.js';

describe('Authentication & User Profile API', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('registers a new user, hashes password with Argon2id, and returns session token', async () => {
    const { res, payload } = await registerTestUser({
      username: 'alice_dev',
      email: 'alice@example.com',
      displayName: 'Alice Developer',
    });

    expect(res.status).toBe(201);
    expect(res.body.user.username).toBe('alice_dev');
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(typeof res.body.sessionToken).toBe('string');

    const dbUser = await prisma.user.findUnique({ where: { username: 'alice_dev' } });
    expect(dbUser).not.toBeNull();
    expect(dbUser!.passwordHash).not.toBe(payload.password);
    expect(dbUser!.passwordHash.startsWith('$argon2id$')).toBe(true);
  });

  it('rejects duplicate username and duplicate email', async () => {
    await registerTestUser({ username: 'dupuser', email: 'dup@example.com' });

    const dupUsername = await registerTestUser({
      username: 'dupuser',
      email: 'other@example.com',
    });
    expect(dupUsername.res.status).toBe(409);

    const dupEmail = await registerTestUser({
      username: 'otheruser',
      email: 'dup@example.com',
    });
    expect(dupEmail.res.status).toBe(409);
  });

  it('returns field-level validation errors for invalid email, empty/short username, weak password, and missing displayName', async () => {
    const invalidEmail = await request(app).post('/api/auth/register').send({
      username: 'valid_user',
      email: 'bad-email',
      password: 'StrongPassword123',
      displayName: 'Valid Name',
    });
    expect(invalidEmail.status).toBe(400);
    expect(invalidEmail.body.success).toBe(false);
    expect(invalidEmail.body.errors.some((e: { field: string }) => e.field === 'email')).toBe(true);

    const emptyUsername = await request(app).post('/api/auth/register').send({
      username: '',
      email: 'valid@example.com',
      password: 'StrongPassword123',
      displayName: 'Valid Name',
    });
    expect(emptyUsername.status).toBe(400);
    expect(emptyUsername.body.errors.some((e: { field: string }) => e.field === 'username')).toBe(true);

    const shortUsername = await request(app).post('/api/auth/register').send({
      username: 'ab',
      email: 'valid@example.com',
      password: 'StrongPassword123',
      displayName: 'Valid Name',
    });
    expect(shortUsername.status).toBe(400);
    expect(shortUsername.body.errors.some((e: { field: string }) => e.field === 'username')).toBe(true);

    const missingDisplay = await request(app).post('/api/auth/register').send({
      username: 'valid_user2',
      email: 'valid2@example.com',
      password: 'StrongPassword123',
      displayName: '   ',
    });
    expect(missingDisplay.status).toBe(400);
    expect(missingDisplay.body.errors.some((e: { field: string }) => e.field === 'displayName')).toBe(true);

    const weakPass = await request(app).post('/api/auth/register').send({
      username: 'weakpass',
      email: 'weak@example.com',
      password: 'abc',
      displayName: 'Weak Pass',
    });

    expect(weakPass.status).toBe(400);
    expect(weakPass.body.error.code).toBe('VALIDATION_ERROR');
    expect(weakPass.body.errors.some((e: { field: string }) => e.field === 'password')).toBe(true);
  });

  it('logs in with username or email and returns generic error on invalid credentials', async () => {
    await registerTestUser({
      username: 'bob_dev',
      email: 'bob@example.com',
      password: 'ValidPassword123',
    });

    const loginByEmail = await request(app).post('/api/auth/login').send({
      identifier: 'bob@example.com',
      password: 'ValidPassword123',
    });
    expect(loginByEmail.status).toBe(200);
    expect(loginByEmail.body.sessionToken).toBeTruthy();

    const wrongPass = await request(app).post('/api/auth/login').send({
      identifier: 'bob_dev',
      password: 'WrongPassword123',
    });
    const unknownUser = await request(app).post('/api/auth/login').send({
      identifier: 'nonexistent',
      password: 'WrongPassword123',
    });

    expect(wrongPass.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect(wrongPass.body.error.message).toBe(unknownUser.body.error.message);
  });

  it('blocks unauthenticated access, handles logout revocation, and rejects expired sessions', async () => {
    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const { token } = await registerTestUser();

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(200);

    const logout = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logout.status).toBe(200);

    const afterLogout = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(afterLogout.status).toBe(401);

    // Expired session check
    const second = await registerTestUser();
    await prisma.session.update({
      where: { tokenHash: hashToken(second.token) },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const expiredRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${second.token}`);
    expect(expiredRes.status).toBe(401);
  });

  it('updates user profile and prevents mass assignment of protected fields', async () => {
    const { token } = await registerTestUser({ displayName: 'Initial Name' });

    const validPatch = await request(app)
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ displayName: 'Updated Name' });

    expect(validPatch.status).toBe(200);
    expect(validPatch.body.user.displayName).toBe('Updated Name');

    const massAssign = await request(app)
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ displayName: 'Hacked', id: '00000000-0000-0000-0000-000000000000' });

    expect(massAssign.status).toBe(400);
  });
});
