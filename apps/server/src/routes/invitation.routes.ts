import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { InvitationService } from '../services/invitation.service.js';

export const invitationRouter = Router();

invitationRouter.use(requireAuth);

invitationRouter.post('/:code/accept', async (req, res) => {
  const room = await InvitationService.acceptInvitation(String(req.params.code), req.user!.id);
  res.status(200).json({ room });
});
