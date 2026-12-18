import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { app, registerTestUser, resetDatabase } from './helpers.js';

describe('Rooms & Membership API', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('creates a real room, persists ownership, and lists rooms for the user', async () => {
    const owner = await registerTestUser();

    const createRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        name: 'Backend Pairing',
        description: 'Phase 2 real room',
        visibility: 'PUBLIC',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.room.id).toBeTruthy();
    expect(createRes.body.room.roomCode).toMatch(/^SYNC-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(createRes.body.room.currentRole).toBe('OWNER');
    expect(createRes.body.room.memberCount).toBe(1);

    const listRes = await request(app)
      .get('/api/rooms')
      .set('Authorization', `Bearer ${owner.token}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.rooms).toHaveLength(1);
    expect(listRes.body.rooms[0].roomCode).toBe(createRes.body.room.roomCode);
  });

  it('allows another user to join a PUBLIC room, prevents duplicate join, and allows leaving', async () => {
    const owner = await registerTestUser();
    const guest = await registerTestUser();

    const createRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Public Room', visibility: 'PUBLIC' });

    const roomCode = createRes.body.room.roomCode as string;

    const joinRes = await request(app)
      .post(`/api/rooms/${roomCode}/join`)
      .set('Authorization', `Bearer ${guest.token}`)
      .send({});

    expect(joinRes.status).toBe(200);
    expect(joinRes.body.room.currentRole).toBe('EDITOR');
    expect(joinRes.body.room.memberCount).toBe(2);

    // Duplicate join rejected
    const dupJoin = await request(app)
      .post(`/api/rooms/${roomCode}/join`)
      .set('Authorization', `Bearer ${guest.token}`)
      .send({});
    expect(dupJoin.status).toBe(409);

    // Guest leaves
    const leaveRes = await request(app)
      .post(`/api/rooms/${roomCode}/leave`)
      .set('Authorization', `Bearer ${guest.token}`);
    expect(leaveRes.status).toBe(200);
    expect(leaveRes.body.left).toBe(true);

    // Owner cannot leave without deleting
    const ownerLeave = await request(app)
      .post(`/api/rooms/${roomCode}/leave`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(ownerLeave.status).toBe(400);
  });

  it('blocks unauthorized private room access and non-owner deletion', async () => {
    const owner = await registerTestUser();
    const stranger = await registerTestUser();

    const createRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Secret Room', visibility: 'PRIVATE' });

    const roomId = createRes.body.room.id as string;

    const viewStranger = await request(app)
      .get(`/api/rooms/${roomId}`)
      .set('Authorization', `Bearer ${stranger.token}`);
    expect(viewStranger.status).toBe(404);

    const joinInvalid = await request(app)
      .post('/api/rooms/SYNC-NOPE-0000/join')
      .set('Authorization', `Bearer ${stranger.token}`)
      .send({});
    expect(joinInvalid.status).toBe(404);

    const deleteByStranger = await request(app)
      .delete(`/api/rooms/${roomId}`)
      .set('Authorization', `Bearer ${stranger.token}`);
    expect(deleteByStranger.status).toBe(404);

    const deleteByOwner = await request(app)
      .delete(`/api/rooms/${roomId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(deleteByOwner.status).toBe(200);
    expect(deleteByOwner.body.deleted).toBe(true);
  });
});
