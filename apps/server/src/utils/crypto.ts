import crypto from 'node:crypto';
import argon2 from 'argon2';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INVITE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Hash a user password using Argon2id.
 */
export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

/**
 * Verify a plaintext password against an Argon2id hash.
 */
export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

/**
 * Generate a cryptographically random opaque session token (base64url).
 */
export function generateOpaqueToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString('base64url');
}

/**
 * Hash an opaque session token or invitation code using SHA-256.
 * Only the hash is stored in the database.
 */
export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

/**
 * Generate a readable, unique-friendly room code (e.g. SYNC-4A8K-9M2P).
 */
export function generateRoomCode(): string {
  const segment = (length: number): string => {
    let out = '';
    for (let i = 0; i < length; i++) {
      const idx = crypto.randomInt(0, ROOM_CODE_ALPHABET.length);
      out += ROOM_CODE_ALPHABET[idx];
    }
    return out;
  };
  return `SYNC-${segment(4)}-${segment(4)}`;
}

/**
 * Generate an invitation code (e.g. INV-8K2M-4P9X-7Q3Z).
 */
export function generateInvitationCode(): string {
  const segment = (length: number): string => {
    let out = '';
    for (let i = 0; i < length; i++) {
      const idx = crypto.randomInt(0, INVITE_CODE_ALPHABET.length);
      out += INVITE_CODE_ALPHABET[idx];
    }
    return out;
  };
  return `INV-${segment(4)}-${segment(4)}-${segment(4)}`;
}
