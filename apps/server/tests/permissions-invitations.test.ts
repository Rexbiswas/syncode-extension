import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { hashToken } from '../src/utils/crypto.js';
import { app, registerTestUser, resetDatabase } from './helpers.js';

describe('Permissions & Invitations API', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('enforces OWNER, EDITOR, and VIEWER permissions and blocks role escalation', async () => {
    const owner = await registerTestUser();
    const editor = await registerTestUser();
    const viewer = await registerTestUser();

    const roomRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'RBAC Room', visibility: 'INVITE_ONLY' });
    const roomId = roomRes.body.room.id as string;

    // Owner creates editor & viewer invitations
    const editorInvite = await request(app)
      .post(`/api/rooms/${roomId}/invitations`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ role: 'EDITOR' });
    expect(editorInvite.status).toBe(201);

    const viewerInvite = await request(app)
      .post(`/api/rooms/${roomId}/invitations`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ role: 'VIEWER' });
    expect(viewerInvite.status).toBe(201);

    // Editor & Viewer accept invitations
    const editorAccept = await request(app)
      .post(`/api/invitations/${editorInvite.body.invitation.code}/accept`)
      .set('Authorization', `Bearer ${editor.token}`);
    expect(editorAccept.status).toBe(200);
    expect(editorAccept.body.room.currentRole).toBe('EDITOR');

    const viewerAccept = await request(app)
      .post(`/api/invitations/${viewerInvite.body.invitation.code}/accept`)
      .set('Authorization', `Bearer ${viewer.token}`);
    expect(viewerAccept.status).toBe(200);
    expect(viewerAccept.body.room.currentRole).toBe('VIEWER');

    // Editor cannot create invitations, escalate role, remove members, or delete room
    const editorCreateInvite = await request(app)
      .post(`/api/rooms/${roomId}/invitations`)
      .set('Authorization', `Bearer ${editor.token}`)
      .send({ role: 'EDITOR' });
    expect(editorCreateInvite.status).toBe(403);

    const editorEscalate = await request(app)
      .patch(`/api/rooms/${roomId}/members/${viewer.user.id}`)
      .set('Authorization', `Bearer ${editor.token}`)
      .send({ role: 'EDITOR' });
    expect(editorEscalate.status).toBe(403);

    const viewerRemove = await request(app)
      .delete(`/api/rooms/${roomId}/members/${editor.user.id}`)
      .set('Authorization', `Bearer ${viewer.token}`);
    expect(viewerRemove.status).toBe(403);

    const editorDeleteRoom = await request(app)
      .delete(`/api/rooms/${roomId}`)
      .set('Authorization', `Bearer ${editor.token}`);
    expect(editorDeleteRoom.status).toBe(403);

    // Owner can change viewer to editor and remove member
    const ownerPromote = await request(app)
      .patch(`/api/rooms/${roomId}/members/${viewer.user.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ role: 'EDITOR' });
    expect(ownerPromote.status).toBe(200);
    expect(ownerPromote.body.member.role).toBe('EDITOR');

    const ownerRemove = await request(app)
      .delete(`/api/rooms/${roomId}/members/${viewer.user.id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(ownerRemove.status).toBe(200);
  });

  it('validates invitation expiration, revocation, invalid codes, and duplicate acceptance', async () => {
    const owner = await registerTestUser();
    const invitee = await registerTestUser();

    const roomRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Invite Room', visibility: 'INVITE_ONLY' });
    const roomId = roomRes.body.room.id as string;

    // Invalid code
    const invalidRes = await request(app)
      .post('/api/invitations/INV-BAD0-0000-0000/accept')
      .set('Authorization', `Bearer ${invitee.token}`);
    expect(invalidRes.status).toBe(404);

    // Revoked invitation
    const toRevoke = await request(app)
      .post(`/api/rooms/${roomId}/invitations`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ role: 'EDITOR' });
    await request(app)
      .delete(`/api/rooms/${roomId}/invitations/${toRevoke.body.invitation.id}`)
      .set('Authorization', `Bearer ${owner.token}`);

    const revokedAccept = await request(app)
      .post(`/api/invitations/${toRevoke.body.invitation.code}/accept`)
      .set('Authorization', `Bearer ${invitee.token}`);
    expect(revokedAccept.status).toBe(400);

    // Expired invitation
    const toExpire = await request(app)
      .post(`/api/rooms/${roomId}/invitations`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ role: 'EDITOR' });
    await prisma.invitation.update({
      where: { codeHash: hashToken(toExpire.body.invitation.code) },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const expiredAccept = await request(app)
      .post(`/api/invitations/${toExpire.body.invitation.code}/accept`)
      .set('Authorization', `Bearer ${invitee.token}`);
    expect(expiredAccept.status).toBe(400);

    // Valid invitation + duplicate acceptance prevention
    const validInvite = await request(app)
      .post(`/api/rooms/${roomId}/invitations`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ role: 'EDITOR', maxUses: 2 });

    const firstAccept = await request(app)
      .post(`/api/invitations/${validInvite.body.invitation.code}/accept`)
      .set('Authorization', `Bearer ${invitee.token}`);
    expect(firstAccept.status).toBe(200);

    const dupAccept = await request(app)
      .post(`/api/invitations/${validInvite.body.invitation.code}/accept`)
      .set('Authorization', `Bearer ${invitee.token}`);
    expect(dupAccept.status).toBe(409);
  });
});
