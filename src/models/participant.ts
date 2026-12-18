/**
 * Role of a participant within a Syncode collaboration room.
 */
export type ParticipantRole = 'host' | 'guest';

/**
 * Presence indicator for a participant.
 */
export type PresenceStatus = 'online' | 'idle' | 'offline';

/**
 * Represents a participant entry in the Syncode UI.
 * In Phase 1, remote participants are mock previews only.
 */
export interface Participant {
	id: string;
	displayName: string;
	initials: string;
	role: ParticipantRole;
	presence: PresenceStatus;
	isLocalUser: boolean;
	isMock: boolean;
	activeFile?: string;
}
