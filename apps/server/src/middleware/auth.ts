import { NextFunction, Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { hashToken } from '../utils/crypto.js';
import {
  isDatabaseConnectionError,
  ServiceUnavailableError,
  UnauthorizedError,
} from '../utils/errors.js';

export const SESSION_COOKIE_NAME = 'syncode_session';

export interface AuthenticatedUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      sessionId?: string;
    }
  }
}

function extractSessionToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.length > 0) {
      return token;
    }
  }

  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }

  return undefined;
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawToken = extractSessionToken(req);
    if (!rawToken) {
      throw new UnauthorizedError('Authentication required.', 'UNAUTHORIZED');
    }

    const tokenHash = hashToken(rawToken);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            email: true,
            displayName: true,
            avatarUrl: true,
            isActive: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
      throw new UnauthorizedError('Session is invalid or has expired.', 'SESSION_EXPIRED');
    }

    if (!session.user.isActive) {
      throw new UnauthorizedError('Account is disabled.', 'ACCOUNT_DISABLED');
    }

    req.sessionId = session.id;
    req.user = {
      id: session.user.id,
      username: session.user.username,
      email: session.user.email,
      displayName: session.user.displayName,
      avatarUrl: session.user.avatarUrl,
      createdAt: session.user.createdAt,
      updatedAt: session.user.updatedAt,
    };

    next();
  } catch (err) {
    if (isDatabaseConnectionError(err)) {
      next(
        new ServiceUnavailableError(
          'Database service is temporarily unavailable. Please ensure PostgreSQL is running.',
          'DATABASE_UNAVAILABLE'
        )
      );
      return;
    }
    next(err);
  }
}
