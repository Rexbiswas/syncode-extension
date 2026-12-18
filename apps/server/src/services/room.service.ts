import { Prisma, RoomRole, RoomStatus, RoomVisibility } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { CreateRoomInput } from '../schemas/room.schema.js';
import { generateRoomCode, hashToken } from '../utils/crypto.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/errors.js';
import { AuthorizationService } from './authorization.service.js';

export class RoomService {
  public static async createRoom(userId: string, input: CreateRoomInput) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const roomCode = generateRoomCode();
      try {
        const room = await prisma.$transaction(async (tx) => {
          const created = await tx.room.create({
            data: {
              roomCode,
              name: input.name,
              description: input.description ?? '',
              visibility: input.visibility ?? RoomVisibility.INVITE_ONLY,
              workspaceMetadata: input.workspaceMetadata ?? Prisma.JsonNull,
              ownerId: userId,
            },
            include: {
              owner: {
                select: {
                  id: true,
                  username: true,
                  displayName: true,
                  avatarUrl: true,
                },
              },
            },
          });

          await tx.membership.create({
            data: {
              userId,
              roomId: created.id,
              role: RoomRole.OWNER,
            },
          });

          return created;
        });

        return {
          id: room.id,
          roomCode: room.roomCode,
          name: room.name,
          description: room.description,
          visibility: room.visibility,
          status: room.status,
          workspaceMetadata: room.workspaceMetadata,
          owner: room.owner,
          currentRole: RoomRole.OWNER,
          memberCount: 1,
          createdAt: room.createdAt,
        };
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          continue;
        }
        throw err;
      }
    }

    throw new ConflictError('Could not allocate a unique room code. Please try again.');
  }

  public static async listUserRooms(userId: string, page = 1, limit = 20) {
    const take = Math.min(Math.max(limit, 1), 50);
    const skip = (Math.max(page, 1) - 1) * take;

    const [memberships, total] = await prisma.$transaction([
      prisma.membership.findMany({
        where: {
          userId,
          isBlocked: false,
          room: { status: RoomStatus.ACTIVE },
        },
        include: {
          room: {
            include: {
              owner: {
                select: {
                  id: true,
                  username: true,
                  displayName: true,
                  avatarUrl: true,
                },
              },
              _count: {
                select: {
                  memberships: { where: { isBlocked: false } },
                },
              },
            },
          },
        },
        orderBy: { room: { createdAt: 'desc' } },
        skip,
        take,
      }),
      prisma.membership.count({
        where: {
          userId,
          isBlocked: false,
          room: { status: RoomStatus.ACTIVE },
        },
      }),
    ]);

    return {
      rooms: memberships.map((m) => ({
        id: m.room.id,
        roomCode: m.room.roomCode,
        name: m.room.name,
        description: m.room.description,
        visibility: m.room.visibility,
        status: m.room.status,
        owner: m.room.owner,
        currentRole: m.role,
        memberCount: m.room._count.memberships,
        createdAt: m.room.createdAt,
      })),
      pagination: {
        page: Math.max(page, 1),
        limit: take,
        total,
      },
    };
  }

  public static async getRoomDetails(roomIdOrCode: string, userId: string) {
    const { room, membership } = await AuthorizationService.authorizeRoomAction(
      roomIdOrCode,
      userId,
      'VIEW_ROOM'
    );

    const details = await prisma.room.findUnique({
      where: { id: room.id },
      include: {
        owner: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
          },
        },
        _count: {
          select: {
            memberships: { where: { isBlocked: false } },
          },
        },
      },
    });

    if (!details) {
      throw new NotFoundError('Room not found.', 'ROOM_NOT_FOUND');
    }

    return {
      id: details.id,
      roomCode: details.roomCode,
      name: details.name,
      description: details.description,
      visibility: details.visibility,
      status: details.status,
      workspaceMetadata: details.workspaceMetadata,
      owner: details.owner,
      currentRole: membership.role,
      memberCount: details._count.memberships,
      createdAt: details.createdAt,
    };
  }

  public static async joinRoom(roomIdOrCode: string, userId: string, invitationCode?: string) {
    const { room, membership } = await AuthorizationService.resolveRoomContext(roomIdOrCode, userId);

    if (membership) {
      if (membership.isBlocked) {
        throw new ForbiddenError('You have been removed or blocked from this room.', 'MEMBER_BLOCKED');
      }
      throw new ConflictError('You are already a member of this room.', 'ALREADY_MEMBER');
    }

    const activeCount = await prisma.membership.count({
      where: { roomId: room.id, isBlocked: false },
    });
    if (activeCount >= room.maxMembers) {
      throw new BadRequestError('This room has reached its maximum member capacity.', 'ROOM_FULL');
    }

    let assignedRole: RoomRole = RoomRole.EDITOR;

    if (room.visibility === RoomVisibility.PRIVATE) {
      if (!invitationCode) {
        throw new NotFoundError('Room not found.', 'ROOM_NOT_FOUND');
      }
      assignedRole = await this.consumeInvitationForRoom(room.id, invitationCode);
    } else if (room.visibility === RoomVisibility.INVITE_ONLY) {
      if (!invitationCode) {
        throw new ForbiddenError(
          'An invitation code is required to join this room.',
          'INVITATION_REQUIRED'
        );
      }
      assignedRole = await this.consumeInvitationForRoom(room.id, invitationCode);
    } else if (invitationCode) {
      assignedRole = await this.consumeInvitationForRoom(room.id, invitationCode);
    }

    await prisma.membership.create({
      data: {
        userId,
        roomId: room.id,
        role: assignedRole,
      },
    });

    return this.getRoomDetails(room.id, userId);
  }

  public static async leaveRoom(roomIdOrCode: string, userId: string) {
    const { room, membership } = await AuthorizationService.authorizeRoomAction(
      roomIdOrCode,
      userId,
      'VIEW_ROOM'
    );

    if (membership.role === RoomRole.OWNER) {
      throw new BadRequestError(
        'Room owners cannot leave without deleting the room.',
        'OWNER_CANNOT_LEAVE'
      );
    }

    await prisma.membership.delete({
      where: { id: membership.id },
    });

    return {
      roomId: room.id,
      roomCode: room.roomCode,
      left: true,
    };
  }

  public static async deleteRoom(roomIdOrCode: string, userId: string) {
    const { room } = await AuthorizationService.authorizeRoomAction(
      roomIdOrCode,
      userId,
      'DELETE_ROOM'
    );

    await prisma.$transaction(async (tx) => {
      await tx.invitation.deleteMany({ where: { roomId: room.id } });
      await tx.membership.deleteMany({ where: { roomId: room.id } });
      await tx.room.delete({ where: { id: room.id } });
    });

    return {
      deleted: true,
      roomId: room.id,
      roomCode: room.roomCode,
    };
  }

  public static async listMembers(roomIdOrCode: string, userId: string) {
    const { room } = await AuthorizationService.authorizeRoomAction(
      roomIdOrCode,
      userId,
      'VIEW_MEMBERS'
    );

    const members = await prisma.membership.findMany({
      where: { roomId: room.id, isBlocked: false },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
    });

    return members.map((m) => ({
      userId: m.user.id,
      username: m.user.username,
      displayName: m.user.displayName,
      avatarUrl: m.user.avatarUrl,
      role: m.role,
      joinedAt: m.joinedAt,
      isCurrentUser: m.user.id === userId,
    }));
  }

  public static async updateMemberRole(
    roomIdOrCode: string,
    actorUserId: string,
    targetUserId: string,
    newRole: RoomRole
  ) {
    const { room } = await AuthorizationService.authorizeRoomAction(
      roomIdOrCode,
      actorUserId,
      'MANAGE_MEMBERS'
    );

    if (actorUserId === targetUserId) {
      throw new BadRequestError('Owners cannot change their own role.', 'CANNOT_MODIFY_SELF');
    }

    const targetMembership = await prisma.membership.findUnique({
      where: { userId_roomId: { userId: targetUserId, roomId: room.id } },
    });

    if (!targetMembership || targetMembership.isBlocked) {
      throw new NotFoundError('Target member not found in this room.', 'MEMBER_NOT_FOUND');
    }

    if (targetMembership.role === RoomRole.OWNER) {
      throw new ForbiddenError('Cannot modify the room owner role.', 'CANNOT_MODIFY_OWNER');
    }

    const updated = await prisma.membership.update({
      where: { id: targetMembership.id },
      data: { role: newRole },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
          },
        },
      },
    });

    return {
      userId: updated.user.id,
      username: updated.user.username,
      displayName: updated.user.displayName,
      avatarUrl: updated.user.avatarUrl,
      role: updated.role,
      joinedAt: updated.joinedAt,
    };
  }

  public static async removeMember(
    roomIdOrCode: string,
    actorUserId: string,
    targetUserId: string
  ) {
    const { room } = await AuthorizationService.authorizeRoomAction(
      roomIdOrCode,
      actorUserId,
      'MANAGE_MEMBERS'
    );

    if (actorUserId === targetUserId) {
      throw new BadRequestError('Use leave room instead of removing yourself.', 'CANNOT_REMOVE_SELF');
    }

    const targetMembership = await prisma.membership.findUnique({
      where: { userId_roomId: { userId: targetUserId, roomId: room.id } },
    });

    if (!targetMembership) {
      throw new NotFoundError('Target member not found in this room.', 'MEMBER_NOT_FOUND');
    }

    if (targetMembership.role === RoomRole.OWNER) {
      throw new ForbiddenError('The room owner cannot be removed.', 'CANNOT_REMOVE_OWNER');
    }

    await prisma.membership.delete({
      where: { id: targetMembership.id },
    });

    return {
      removed: true,
      roomId: room.id,
      userId: targetUserId,
    };
  }

  private static async consumeInvitationForRoom(
    roomId: string,
    rawCode: string
  ): Promise<RoomRole> {
    const codeHash = hashToken(rawCode.trim().toUpperCase());
    const invitation = await prisma.invitation.findUnique({
      where: { codeHash },
    });

    if (!invitation || invitation.roomId !== roomId) {
      throw new BadRequestError('Invalid invitation code for this room.', 'INVALID_INVITATION');
    }
    if (invitation.revokedAt !== null) {
      throw new BadRequestError('This invitation has been revoked.', 'INVITATION_REVOKED');
    }
    if (invitation.expiresAt <= new Date()) {
      throw new BadRequestError('This invitation has expired.', 'INVITATION_EXPIRED');
    }
    if (invitation.maxUses !== null && invitation.useCount >= invitation.maxUses) {
      throw new BadRequestError('This invitation has reached its usage limit.', 'INVITATION_EXHAUSTED');
    }

    await prisma.invitation.update({
      where: { id: invitation.id },
      data: { useCount: { increment: 1 } },
    });

    return invitation.role;
  }
}
