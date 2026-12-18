import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AuthenticatedUser } from '../middleware/auth.js';
import { LoginInput, RegisterInput } from '../schemas/auth.schema.js';
import { generateOpaqueToken, hashPassword, hashToken, verifyPassword } from '../utils/crypto.js';
import { BadRequestError, ConflictError, UnauthorizedError } from '../utils/errors.js';
import { EmailService } from './email.service.js';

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
        throw new ConflictError('Username is already taken.', 'USERNAME_TAKEN', [
          { field: 'username', message: 'Username is already taken.' },
        ]);
      }
      throw new ConflictError('An account with this email already exists.', 'EMAIL_TAKEN', [
        { field: 'email', message: 'An account with this email already exists.' },
      ]);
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

  public static async requestPasswordReset(rawEmail: string): Promise<{ message: string }> {
    const genericResponse = {
      message: 'If an account exists for this email, password reset instructions have been sent.',
    };

    const email = rawEmail.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, isActive: true },
    });

    if (!user || !user.isActive) {
      return genericResponse;
    }

    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashToken(rawToken);
    const expiresInMinutes = env.PASSWORD_RESET_TTL_MINUTES;
    const expiresAt = new Date(Date.now() + expiresInMinutes * 60 * 1000);

    await prisma.$transaction(async (tx) => {
      await tx.passwordReset.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      });

      await tx.passwordReset.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });
    });

    const resetUrl = `${env.appPublicUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
    await EmailService.sendPasswordResetEmail(user.email, resetUrl, expiresInMinutes);

    return genericResponse;
  }

  public static async verifyResetToken(rawToken: string): Promise<boolean> {
    const token = rawToken.trim();
    if (!token) {
      return false;
    }
    const tokenHash = hashToken(token);
    const record = await prisma.passwordReset.findUnique({
      where: { tokenHash },
      include: { user: { select: { isActive: true } } },
    });

    if (!record || record.usedAt !== null || record.expiresAt <= new Date() || !record.user.isActive) {
      return false;
    }

    return true;
  }

  public static async resetPassword(
    rawToken: string,
    newPassword: string
  ): Promise<{ reset: boolean; message: string }> {
    const tokenHash = hashToken(rawToken.trim());
    const record = await prisma.passwordReset.findUnique({
      where: { tokenHash },
      include: { user: { select: { id: true, isActive: true } } },
    });

    if (!record || record.usedAt !== null || record.expiresAt <= new Date()) {
      throw new BadRequestError(
        'This password reset link is invalid or has expired.',
        'INVALID_RESET_TOKEN'
      );
    }

    if (!record.user.isActive) {
      throw new UnauthorizedError('Account is disabled.', 'ACCOUNT_DISABLED');
    }

    const passwordHash = await hashPassword(newPassword);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: record.user.id },
        data: { passwordHash },
      });

      await tx.passwordReset.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      });

      await tx.session.updateMany({
        where: { userId: record.user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    return {
      reset: true,
      message: 'Password has been reset successfully. Please sign in with your new password.',
    };
  }
}
