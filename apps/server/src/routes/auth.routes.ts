import { Router } from 'express';
import { env } from '../config/env.js';
import { requireAuth, SESSION_COOKIE_NAME } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validate.js';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../schemas/auth.schema.js';
import { AuthService } from '../services/auth.service.js';

export const authRouter = Router();

authRouter.post('/register', authRateLimiter, validateBody(registerSchema), async (req, res) => {
  const result = await AuthService.register(req.body, {
    userAgent: req.get('user-agent'),
    ipAddress: req.ip,
  });

  res.cookie(SESSION_COOKIE_NAME, result.sessionToken, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    expires: result.expiresAt,
  });

  res.status(201).json({
    user: result.user,
    sessionToken: result.sessionToken,
    expiresAt: result.expiresAt,
  });
});

authRouter.post('/login', authRateLimiter, validateBody(loginSchema), async (req, res) => {
  const result = await AuthService.login(req.body, {
    userAgent: req.get('user-agent'),
    ipAddress: req.ip,
  });

  res.cookie(SESSION_COOKIE_NAME, result.sessionToken, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    expires: result.expiresAt,
  });

  res.status(200).json({
    user: result.user,
    sessionToken: result.sessionToken,
    expiresAt: result.expiresAt,
  });
});

authRouter.post('/logout', requireAuth, async (req, res) => {
  if (req.sessionId) {
    await AuthService.logout(req.sessionId);
  }
  res.clearCookie(SESSION_COOKIE_NAME);
  res.status(200).json({ loggedOut: true });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.status(200).json({
    user: AuthService.getMe(req.user!),
  });
});

authRouter.post(
  '/forgot-password',
  authRateLimiter,
  validateBody(forgotPasswordSchema),
  async (req, res) => {
    const result = await AuthService.requestPasswordReset(req.body.email);
    res.status(200).json(result);
  }
);

authRouter.post(
  '/reset-password',
  authRateLimiter,
  validateBody(resetPasswordSchema),
  async (req, res) => {
    const result = await AuthService.resetPassword(req.body.token, req.body.password);
    res.status(200).json(result);
  }
);
