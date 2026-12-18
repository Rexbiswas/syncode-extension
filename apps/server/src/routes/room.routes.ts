import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createInvitationSchema,
  createRoomSchema,
  joinRoomSchema,
  updateMemberRoleSchema,
} from '../schemas/room.schema.js';
import { InvitationService } from '../services/invitation.service.js';
import { RoomService } from '../services/room.service.js';

export const roomRouter = Router();

roomRouter.use(requireAuth);

roomRouter.post('/', validateBody(createRoomSchema), async (req, res) => {
  const room = await RoomService.createRoom(req.user!.id, req.body);
  res.status(201).json({ room });
});

roomRouter.get('/', async (req, res) => {
  const page = Number(req.query.page ?? 1) || 1;
  const limit = Number(req.query.limit ?? 20) || 20;
  const data = await RoomService.listUserRooms(req.user!.id, page, limit);
  res.status(200).json(data);
});

roomRouter.get('/:id', async (req, res) => {
  const room = await RoomService.getRoomDetails(String(req.params.id), req.user!.id);
  res.status(200).json({ room });
});

roomRouter.post('/:id/join', validateBody(joinRoomSchema), async (req, res) => {
  const room = await RoomService.joinRoom(
    String(req.params.id),
    req.user!.id,
    req.body?.invitationCode
  );
  res.status(200).json({ room });
});

roomRouter.post('/:id/leave', async (req, res) => {
  const result = await RoomService.leaveRoom(String(req.params.id), req.user!.id);
  res.status(200).json(result);
});

roomRouter.delete('/:id', async (req, res) => {
  const result = await RoomService.deleteRoom(String(req.params.id), req.user!.id);
  res.status(200).json(result);
});

// Members
roomRouter.get('/:id/members', async (req, res) => {
  const members = await RoomService.listMembers(String(req.params.id), req.user!.id);
  res.status(200).json({ members });
});

roomRouter.patch(
  '/:id/members/:userId',
  validateBody(updateMemberRoleSchema),
  async (req, res) => {
    const member = await RoomService.updateMemberRole(
      String(req.params.id),
      req.user!.id,
      String(req.params.userId),
      req.body.role
    );
    res.status(200).json({ member });
  }
);

roomRouter.delete('/:id/members/:userId', async (req, res) => {
  const result = await RoomService.removeMember(
    String(req.params.id),
    req.user!.id,
    String(req.params.userId)
  );
  res.status(200).json(result);
});

// Room Invitations
roomRouter.post(
  '/:id/invitations',
  validateBody(createInvitationSchema),
  async (req, res) => {
    const invitation = await InvitationService.createInvitation(
      String(req.params.id),
      req.user!.id,
      req.body
    );
    res.status(201).json({ invitation });
  }
);

roomRouter.get('/:id/invitations', async (req, res) => {
  const invitations = await InvitationService.listInvitations(
    String(req.params.id),
    req.user!.id
  );
  res.status(200).json({ invitations });
});

roomRouter.delete('/:id/invitations/:invitationId', async (req, res) => {
  const result = await InvitationService.revokeInvitation(
    String(req.params.id),
    String(req.params.invitationId),
    req.user!.id
  );
  res.status(200).json(result);
});
