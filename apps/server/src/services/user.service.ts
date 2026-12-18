import { prisma } from '../config/prisma.js';
import { UpdateProfileInput } from '../schemas/user.schema.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';

export class UserService {
  public static async getProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        createdAt: true,
        updatedAt: true,
        ownedRooms: {
          where: { status: 'ACTIVE' },
          select: {
            id: true,
            roomCode: true,
            name: true,
            visibility: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
        memberships: {
          where: { isBlocked: false, room: { status: 'ACTIVE' } },
          select: {
            role: true,
            joinedAt: true,
            room: {
              select: {
                id: true,
                roomCode: true,
                name: true,
                visibility: true,
                createdAt: true,
              },
            },
          },
          orderBy: { joinedAt: 'desc' },
        },
      },
    });

    if (!user) {
      throw new NotFoundError('User profile not found.', 'USER_NOT_FOUND');
    }

    return user;
  }

  public static async updateProfile(userId: string, input: UpdateProfileInput) {
    if (input.username !== undefined) {
      const existing = await prisma.user.findFirst({
        where: {
          username: input.username,
          NOT: { id: userId },
        },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictError('Username is already taken.', 'USERNAME_TAKEN');
      }
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.username !== undefined ? { username: input.username } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
      },
      select: {
        id: true,
        username: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return updated;
  }
}
