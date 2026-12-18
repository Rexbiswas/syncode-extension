export type RoomRole = 'OWNER' | 'EDITOR' | 'VIEWER';
export type RoomVisibility = 'PUBLIC' | 'PRIVATE' | 'INVITE_ONLY';
export type RoomStatus = 'ACTIVE' | 'ARCHIVED';

export interface UserSummary {
	id: string;
	username: string;
	displayName: string;
	avatarUrl: string | null;
}

export interface AuthUser extends UserSummary {
	email: string;
	createdAt: string;
}

export interface RoomMember {
	userId: string;
	username: string;
	displayName: string;
	avatarUrl: string | null;
	role: RoomRole;
	joinedAt: string;
	isCurrentUser: boolean;
}

export interface RoomDetails {
	id: string;
	roomCode: string;
	name: string;
	description: string;
	visibility: RoomVisibility;
	status: RoomStatus;
	owner: UserSummary;
	currentRole: RoomRole;
	memberCount: number;
	createdAt: string;
	workspaceMetadata?: {
		folders?: Array<{ name: string }>;
	} | null;
}

export interface InvitationDetails {
	id: string;
	code?: string;
	proposedUri?: string;
	codePrefix: string;
	roomId?: string;
	roomCode?: string;
	role: RoomRole;
	maxUses: number | null;
	useCount: number;
	expiresAt: string;
	createdAt: string;
}
