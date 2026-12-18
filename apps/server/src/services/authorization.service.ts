import { Membership, Room, RoomRole, RoomStatus, RoomVisibility } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';

export type RoomAction =
  | 'VIEW_ROOM'
  | 'VIEW_MEMBERS'
  | 'INVITE_USERS'
  | 'MANAGE_MEMBERS'
  | 'MANAGE_ROOM'
  | 'DELETE_ROOM';

const ROLE_PERMISSIONS: Record<RoomRole, ReadonlySet<RoomAction>> = {
  OWNER: new Set<RoomAction>([
    'VIEW_ROOM',
    'VIEW_MEMBERS',
    'INVITE_USERS',
    'MANAGE_MEMBERS',
    'MANAGE_ROOM',
    'DELETE_ROOM',
  ]),
  EDITOR: new Set<RoomAction>(['VIEW_ROOM', 'VIEW_MEMBERS']),
  VIEWER: new Set<RoomAction>(['VIEW_ROOM', 'VIEW_MEMBERS']),
};

export interface RoomAccessContext {
  room: Room;
  membership: Membership | null;
}

/**
 * Centralized backend authorization service for room access and RBAC.
 */
export class AuthorizationService {
  /**
   * Resolves a room by UUID or roomCode (e.g. SYNC-XXXX-XXXX) and the user's membership.
   */
  public static async resolveRoomContext(
    roomIdOrCode: string,
    userId: string
  ): Promise<RoomAccessContext> {
    const normalized = roomIdOrCode.trim();
    const room = await prisma.room.findFirst({
      where: {
        OR: [{ id: normalized }, { roomCode: normalized.toUpperCase() }],
      },
    });

    if (!room || room.status === RoomStatus.ARCHIVED) {
      throw new NotFoundError('Room not found.', 'ROOM_NOT_FOUND');
    }

    const membership = await prisma.membership.findUnique({
      where: {
        userId_roomId: {
          userId,
          roomId: room.id,
        },
      },
    });

    return { room, membership };
  }

  public static hasPermission(role: RoomRole, action: RoomAction): boolean {
    return ROLE_PERMISSIONS[role].has(action);
  }

  public static async authorizeRoomAction(
    roomIdOrCode: string,
    userId: string,
    action: RoomAction
  ): Promise<{ room: Room; membership: Membership }> {
    const { room, membership } = await this.resolveRoomContext(roomIdOrCode, userId);

    if (!membership || membership.isBlocked) {
      // Do not reveal private room existence details to unauthorized users
      if (room.visibility === RoomVisibility.PRIVATE && !membership) {
        throw new NotFoundError('Room not found.', 'ROOM_NOT_FOUND');
      }
      throw new ForbiddenError('You are not a member of this room.', 'NOT_A_MEMBER');
    }

    if (!this.hasPermission(membership.role, action)) {
      throw new ForbiddenError(
        `Your role (${membership.role}) does not allow this action.`,
        'INSUFFICIENT_ROLE'
      );
    }

    return { room, membership };
  }
}
