import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AuthenticatedUser } from '../middleware/auth.js';
import { LoginInput, RegisterInput } from '../schemas/auth.schema.js';
import { generateOpaqueToken, hashPassword, hashToken, verifyPassword } from '../utils/crypto.js';
import { ConflictError, UnauthorizedError } from '../utils/errors.js';

export interface PublicUserDto {
  id: string;
  username: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  createdAt: Date;
}

export interface AuthSessionResult {
  user: PublicUserDto;
  sessionToken: string;
  expiresAt: Date;
}

function toPublicUser(user: {
  id: string;
  username: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  createdAt: Date;
}): PublicUserDto {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt,
  };
}

export class AuthService {
  public static async register(
    input: RegisterInput,
    metadata?: { userAgent?: string; ipAddress?: string }
  ): Promise<AuthSessionResult> {
    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ username: input.username }, { email: input.email.toLowerCase() }],
      },
      select: { username: true, email: true },
    });

    if (existing) {
      if (existing.username === input.username) {
        throw new ConflictError('Username is already taken.', 'USERNAME_TAKEN');
      }
      throw new ConflictError('An account with this email already exists.', 'EMAIL_TAKEN');
    }

    const passwordHash = await hashPassword(input.password);
    const rawToken = generateOpaqueToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + env.SESSION_TTL_HOURS * 60 * 60 * 1000);

    const user = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          username: input.username,
          email: input.email.toLowerCase(),
          displayName: input.displayName,
          passwordHash,
        },
        select: {
          id: true,
          username: true,
          email: true,
          displayName: true,
          avatarUrl: true,
          createdAt: true,
        },
      });

      await tx.session.create({
        data: {
          tokenHash,
          userId: createdUser.id,
          userAgent: metadata?.userAgent,
          ipAddress: metadata?.ipAddress,
          expiresAt,
        },
      });

      return createdUser;
    });

    return {
      user: toPublicUser(user),
      sessionToken: rawToken,
      expiresAt,
    };
  }

  public static async login(
    input: LoginInput,
    metadata?: { userAgent?: string; ipAddress?: string }
  ): Promise<AuthSessionResult> {
    const identifier = input.identifier.trim();
    const user = await prisma.user.findFirst({
      where: {
        OR: [{ username: identifier }, { email: identifier.toLowerCase() }],
      },
    });

    // Constant-shape generic error message to avoid leaking account existence
    if (!user) {
      throw new UnauthorizedError('Invalid username/email or password.', 'INVALID_CREDENTIALS');
    }

    const validPassword = await verifyPassword(user.passwordHash, input.password);
    if (!validPassword) {
      throw new UnauthorizedError('Invalid username/email or password.', 'INVALID_CREDENTIALS');
    }

    if (!user.isActive) {
      throw new UnauthorizedError('Account is disabled.', 'ACCOUNT_DISABLED');
    }

    const rawToken = generateOpaqueToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + env.SESSION_TTL_HOURS * 60 * 60 * 1000);

    await prisma.session.create({
      data: {
        tokenHash,
        userId: user.id,
        userAgent: metadata?.userAgent,
        ipAddress: metadata?.ipAddress,
        expiresAt,
      },
    });

    return {
      user: toPublicUser(user),
      sessionToken: rawToken,
      expiresAt,
    };
  }

  public static async logout(sessionId: string): Promise<void> {
    await prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  public static getMe(user: AuthenticatedUser): PublicUserDto {
    return toPublicUser(user);
  }
}
