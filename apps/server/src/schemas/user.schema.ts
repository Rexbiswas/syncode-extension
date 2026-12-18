import { z } from 'zod';

export const updateProfileSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(1, 'Display name cannot be empty.')
      .max(60, 'Display name must be 60 characters or fewer.')
      .optional(),
    username: z
      .string()
      .trim()
      .min(3, 'Username must be at least 3 characters.')
      .max(32, 'Username must be 32 characters or fewer.')
      .regex(
        /^[a-zA-Z0-9_-]+$/,
        'Username may only contain letters, numbers, underscores, and hyphens.'
      )
      .optional(),
    avatarUrl: z
      .string()
      .trim()
      .url('Avatar URL must be a valid URL.')
      .refine((val) => val.startsWith('https://') || val.startsWith('http://'), {
        message: 'Avatar URL must use http or https.',
      })
      .nullable()
      .optional(),
  })
  .strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
