const ROOM_NAME_MIN_LENGTH = 2;
const ROOM_NAME_MAX_LENGTH = 60;
const ROOM_ID_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,30}[A-Z0-9]$/;
const ROOM_ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Validates a room name entered by the user.
 * Returns a user-facing error message, or undefined when valid.
 */
export function validateRoomName(rawName: string): string | undefined {
	const trimmed = rawName.trim();
	if (!trimmed) {
		return 'Room name cannot be empty.';
	}
	if (trimmed.length < ROOM_NAME_MIN_LENGTH) {
		return `Room name must be at least ${ROOM_NAME_MIN_LENGTH} characters.`;
	}
	if (trimmed.length > ROOM_NAME_MAX_LENGTH) {
		return `Room name must be ${ROOM_NAME_MAX_LENGTH} characters or fewer.`;
	}
	return undefined;
}

/**
 * Normalizes a room ID or invitation code for consistent validation and display.
 */
export function normalizeRoomId(rawRoomId: string): string {
	return rawRoomId.trim().toUpperCase();
}

/**
 * Validates a room ID or invitation code.
 * Accepts uppercase alphanumeric codes with optional hyphens (4 to 32 chars).
 */
export function validateRoomId(rawRoomId: string): string | undefined {
	const normalized = normalizeRoomId(rawRoomId);
	if (!normalized) {
		return 'Room ID cannot be empty.';
	}
	if (normalized.length < 4 || normalized.length > 32) {
		return 'Room ID must be between 4 and 32 characters.';
	}
	if (!ROOM_ID_PATTERN.test(normalized) || normalized.includes('--')) {
		return 'Room ID may only contain letters, numbers, and single hyphens (e.g. SYNC-4A8K-9M2P).';
	}
	return undefined;
}

/**
 * Generates a readable mock room ID for Phase 1 UI testing.
 */
export function generateMockRoomId(): string {
	const segment = (length: number): string => {
		let result = '';
		for (let i = 0; i < length; i++) {
			const idx = Math.floor(Math.random() * ROOM_ID_ALPHABET.length);
			result += ROOM_ID_ALPHABET[idx];
		}
		return result;
	};
	return `SYNC-${segment(4)}-${segment(4)}`;
}

/**
 * Extracts 1-2 uppercase initials from a display name.
 */
export function getInitials(displayName: string): string {
	const parts = displayName.trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0) {
		return 'U';
	}
	if (parts.length === 1) {
		return parts[0].slice(0, 2).toUpperCase();
	}
	return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
