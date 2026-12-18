import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { updateProfileSchema } from '../schemas/user.schema.js';
import { UserService } from '../services/user.service.js';

export const userRouter = Router();

userRouter.use(requireAuth);

userRouter.get('/me', async (req, res) => {
  const profile = await UserService.getProfile(req.user!.id);
  res.status(200).json({ user: profile });
});

userRouter.patch('/me', validateBody(updateProfileSchema), async (req, res) => {
  const updated = await UserService.updateProfile(req.user!.id, req.body);
  res.status(200).json({ user: updated });
});
