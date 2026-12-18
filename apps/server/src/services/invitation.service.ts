import { prisma } from '../config/prisma.js';
import { CreateInvitationInput } from '../schemas/room.schema.js';
import { generateInvitationCode, hashToken } from '../utils/crypto.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { AuthorizationService } from './authorization.service.js';
import { RoomService } from './room.service.js';

export class InvitationService {
  public static async createInvitation(
    roomIdOrCode: string,
    userId: string,
    input: CreateInvitationInput
  ) {
    const { room } = await AuthorizationService.authorizeRoomAction(
      roomIdOrCode,
      userId,
      'INVITE_USERS'
    );

    const rawCode = generateInvitationCode();
    const codeHash = hashToken(rawCode);
    const codePrefix = rawCode.slice(0, 8);
    const expiresAt = new Date(Date.now() + input.expiresInHours * 60 * 60 * 1000);

    const invitation = await prisma.invitation.create({
      data: {
        codeHash,
        codePrefix,
        roomId: room.id,
        createdById: userId,
        role: input.role,
        maxUses: input.maxUses,
        expiresAt,
      },
    });

    return {
      id: invitation.id,
      code: rawCode,
      proposedUri: `syncode://join/${rawCode}`,
      codePrefix: invitation.codePrefix,
      roomId: room.id,
      roomCode: room.roomCode,
      role: invitation.role,
      maxUses: invitation.maxUses,
      useCount: invitation.useCount,
      expiresAt: invitation.expiresAt,
      createdAt: invitation.createdAt,
    };
  }

  public static async listInvitations(roomIdOrCode: string, userId: string) {
    const { room } = await AuthorizationService.authorizeRoomAction(
      roomIdOrCode,
      userId,
      'INVITE_USERS'
    );

    const invitations = await prisma.invitation.findMany({
      where: {
        roomId: room.id,
        revokedAt: null,
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        codePrefix: true,
        role: true,
        maxUses: true,
        useCount: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    return invitations;
  }

  public static async revokeInvitation(
    roomIdOrCode: string,
    invitationId: string,
    userId: string
  ) {
    const { room } = await AuthorizationService.authorizeRoomAction(
      roomIdOrCode,
      userId,
      'INVITE_USERS'
    );

    const invitation = await prisma.invitation.findFirst({
      where: { id: invitationId, roomId: room.id },
    });

    if (!invitation) {
      throw new NotFoundError('Invitation not found.', 'INVITATION_NOT_FOUND');
    }

    await prisma.invitation.update({
      where: { id: invitation.id },
      data: { revokedAt: new Date() },
    });

    return { revoked: true, invitationId: invitation.id };
  }

  public static async acceptInvitation(rawCode: string, userId: string) {
    const normalizedCode = rawCode.trim().toUpperCase();
    const codeHash = hashToken(normalizedCode);

    const invitation = await prisma.invitation.findUnique({
      where: { codeHash },
      include: { room: true },
    });

    if (!invitation || invitation.room.status !== 'ACTIVE') {
      throw new NotFoundError('Invitation not found or invalid.', 'INVALID_INVITATION');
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

    const existingMembership = await prisma.membership.findUnique({
      where: {
        userId_roomId: {
          userId,
          roomId: invitation.roomId,
        },
      },
    });

    if (existingMembership) {
      if (existingMembership.isBlocked) {
        throw new ForbiddenError('You are blocked from joining this room.', 'MEMBER_BLOCKED');
      }
      throw new ConflictError('You are already a member of this room.', 'ALREADY_MEMBER');
    }

    const activeCount = await prisma.membership.count({
      where: { roomId: invitation.roomId, isBlocked: false },
    });
    if (activeCount >= invitation.room.maxMembers) {
      throw new BadRequestError('This room has reached its maximum member capacity.', 'ROOM_FULL');
    }

    await prisma.$transaction([
      prisma.membership.create({
        data: {
          userId,
          roomId: invitation.roomId,
          role: invitation.role,
        },
      }),
      prisma.invitation.update({
        where: { id: invitation.id },
        data: { useCount: { increment: 1 } },
      }),
    ]);

    return RoomService.getRoomDetails(invitation.roomId, userId);
  }
}
