import { Participant, ParticipantRole } from './participant';

/**
 * Connection/lifecycle status for a Phase 1 local mock room.
 */
export type RoomStatus = 'mock-active' | 'mock-joined';

/**
 * Represents a workspace folder or file shown in the Shared Workspace preview.
 */
export interface SharedWorkspaceItem {
	name: string;
	path: string;
	type: 'folder' | 'file';
	access: 'read-write' | 'read-only';
}

/**
 * Phase 1 local preview room state.
 * Clearly separated from future Phase 2 backend/WebSocket room models.
 */
export interface MockRoom {
	id: string;
	name: string;
	description: string;
	owner: string;
	status: RoomStatus;
	currentRole: ParticipantRole;
	participants: Participant[];
	sharedWorkspace: SharedWorkspaceItem[];
	createdAt: string;
	hasUnsavedLocalState: boolean;
	isMock: true;
}

/**
 * Summary entry persisted in globalState for the Recent Rooms list.
 */
export interface RecentRoomSummary {
	id: string;
	name: string;
	description: string;
	lastVisitedAt: string;
	role: ParticipantRole;
	isMock: true;
}
