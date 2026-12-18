import { RoomRole, RoomVisibility } from '@prisma/client';
import { z } from 'zod';

export const createRoomSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Room name must be at least 2 characters.')
    .max(60, 'Room name must be 60 characters or fewer.'),
  description: z
    .string()
    .trim()
    .max(300, 'Description must be 300 characters or fewer.')
    .optional()
    .default(''),
  visibility: z
    .nativeEnum(RoomVisibility)
    .optional()
    .default(RoomVisibility.INVITE_ONLY),
  workspaceMetadata: z
    .object({
      folders: z
        .array(
          z.object({
            name: z.string().trim().min(1).max(120),
          })
        )
        .max(20)
        .optional(),
    })
    .optional(),
});

export const joinRoomSchema = z
  .object({
    invitationCode: z.string().trim().min(4).max(64).optional(),
  })
  .optional()
  .default({});

export const updateMemberRoleSchema = z.object({
  role: z.enum([RoomRole.EDITOR, RoomRole.VIEWER]),
});

export const createInvitationSchema = z.object({
  role: z.enum([RoomRole.EDITOR, RoomRole.VIEWER]).optional().default(RoomRole.EDITOR),
  expiresInHours: z.coerce.number().int().min(1).max(24 * 30).optional().default(48),
  maxUses: z.coerce.number().int().min(1).max(100).nullable().optional().default(null),
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
