import * as vscode from 'vscode';
import { AuthUser, RoomDetails, RoomMember, RoomRole, RoomVisibility } from '../models/room';
import { SyncodeLogger } from '../utils/logger';
import { validateRoomName } from '../utils/validators';
import { ApiError } from './apiClient';
import { AuthService, LoginPayload, RegisterPayload } from './authService';
import { InvitationService } from './invitationService';
import { RoomService } from './roomService';
import { SettingsService } from './settingsService';

const ACTIVE_ROOM_ID_KEY = 'syncode.phase2.activeRoomId';

export interface RoomStateSnapshot {
	user: AuthUser | undefined;
	activeRoom: RoomDetails | undefined;
	members: RoomMember[];
	myRooms: RoomDetails[];
	apiBaseUrl: string;
	backendReachable: boolean;
	lastError: string | undefined;
}

/**
 * Coordinates authenticated user, active backend room, room members, and room list state.
 * Persists only the activeRoomId in workspaceState; session tokens live in VS Code SecretStorage.
 */
export class RoomStateService implements vscode.Disposable {
	private activeRoom: RoomDetails | undefined;
	private members: RoomMember[] = [];
	private myRooms: RoomDetails[] = [];
	private backendReachable = true;
	private lastError: string | undefined;

	private readonly onDidChangeEmitter = new vscode.EventEmitter<RoomStateSnapshot>();
	private readonly disposables: vscode.Disposable[] = [];

	public readonly onDidChange = this.onDidChangeEmitter.event;

	constructor(
		private readonly context: vscode.ExtensionContext,
		private readonly authService: AuthService,
		private readonly roomService: RoomService,
		private readonly invitationService: InvitationService,
		private readonly settingsService: SettingsService,
		private readonly logger: SyncodeLogger
	) {
		this.disposables.push(
			this.authService.onDidChangeAuth((user) => {
				if (!user) {
					this.activeRoom = undefined;
					this.members = [];
					this.myRooms = [];
					void this.context.workspaceState.update(ACTIVE_ROOM_ID_KEY, undefined);
				}
				this.emitSnapshot();
			}),
			this.settingsService.onDidChange(() => {
				this.emitSnapshot();
			})
		);
	}

	public getSnapshot(): RoomStateSnapshot {
		return {
			user: this.authService.getCurrentUser(),
			activeRoom: this.activeRoom,
			members: this.members,
			myRooms: this.myRooms,
			apiBaseUrl: this.settingsService.getSettings().apiBaseUrl,
			backendReachable: this.backendReachable,
			lastError: this.lastError,
		};
	}

	public getActiveRoom(): RoomDetails | undefined {
		return this.activeRoom;
	}

	public getMembers(): RoomMember[] {
		return this.members;
	}

	public async initialize(): Promise<void> {
		const user = await this.authService.restoreSession();
		if (!user) {
			this.emitSnapshot();
			return;
		}

		await this.refreshRooms();

		const savedRoomId = this.context.workspaceState.get<string>(ACTIVE_ROOM_ID_KEY);
		if (savedRoomId) {
			try {
				await this.openRoom(savedRoomId);
			} catch (err) {
				this.logger.warn(
					`Could not restore active room ${savedRoomId}: ${err instanceof Error ? err.message : String(err)}`
				);
				await this.context.workspaceState.update(ACTIVE_ROOM_ID_KEY, undefined);
			}
		}

		this.emitSnapshot();
	}

	public async login(payload: LoginPayload): Promise<AuthUser> {
		this.lastError = undefined;
		try {
			const user = await this.authService.login(payload);
			this.backendReachable = true;
			await this.refreshRooms();
			this.emitSnapshot();
			return user;
		} catch (err) {
			this.handleApiError(err);
			throw err;
		}
	}

	public async register(payload: RegisterPayload): Promise<AuthUser> {
		this.lastError = undefined;
		try {
			const user = await this.authService.register(payload);
			this.backendReachable = true;
			await this.refreshRooms();
			this.emitSnapshot();
			return user;
		} catch (err) {
			this.handleApiError(err);
			throw err;
		}
	}

	public async logout(): Promise<void> {
		this.lastError = undefined;
		await this.authService.logout();
		this.activeRoom = undefined;
		this.members = [];
		this.myRooms = [];
		await this.context.workspaceState.update(ACTIVE_ROOM_ID_KEY, undefined);
		this.emitSnapshot();
	}

	public async refreshRooms(): Promise<RoomDetails[]> {
		if (!this.authService.getCurrentUser()) {
			this.myRooms = [];
			this.emitSnapshot();
			return [];
		}

		try {
			this.myRooms = await this.roomService.listRooms();
			this.backendReachable = true;
			this.lastError = undefined;
			this.emitSnapshot();
			return this.myRooms;
		} catch (err) {
			this.handleApiError(err);
			throw err;
		}
	}

	public async createRoom(
		rawName: string,
		rawDescription = '',
		visibility?: RoomVisibility
	): Promise<RoomDetails> {
		const nameError = validateRoomName(rawName);
		if (nameError) {
			throw new Error(nameError);
		}

		const folders = (vscode.workspace.workspaceFolders ?? []).map((f) => ({ name: f.name }));
		const resolvedVisibility =
			visibility ?? this.settingsService.getSettings().defaultRoomVisibility;

		try {
			const room = await this.roomService.createRoom({
				name: rawName.trim(),
				description: rawDescription.trim(),
				visibility: resolvedVisibility,
				workspaceMetadata: folders.length > 0 ? { folders } : undefined,
			});

			this.backendReachable = true;
			this.lastError = undefined;
			await this.setActiveRoom(room);
			await this.refreshRooms();
			this.logger.info(`Created room "${room.name}" (${room.roomCode}).`);
			return room;
		} catch (err) {
			this.handleApiError(err);
			throw err;
		}
	}

	public async joinByCodeOrInvitation(rawInput: string): Promise<RoomDetails> {
		const cleaned = this.extractCodeFromInput(rawInput);
		if (!cleaned) {
			throw new Error('Room ID or invitation code cannot be empty.');
		}

		try {
			const room = cleaned.toUpperCase().startsWith('INV-')
				? await this.invitationService.acceptInvitation(cleaned)
				: await this.roomService.joinRoom(cleaned);

			this.backendReachable = true;
			this.lastError = undefined;
			await this.setActiveRoom(room);
			await this.refreshRooms();
			this.logger.info(`Joined room "${room.name}" (${room.roomCode}).`);
			return room;
		} catch (err) {
			this.handleApiError(err);
			throw err;
		}
	}

	public async openRoom(roomIdOrCode: string): Promise<RoomDetails> {
		try {
			const room = await this.roomService.getRoomDetails(roomIdOrCode);
			this.backendReachable = true;
			this.lastError = undefined;
			await this.setActiveRoom(room);
			return room;
		} catch (err) {
			this.handleApiError(err);
			throw err;
		}
	}

	public async refreshActiveRoom(): Promise<void> {
		if (!this.activeRoom) {
			return;
		}
		await this.openRoom(this.activeRoom.id);
	}

	public async leaveActiveRoom(): Promise<RoomDetails | undefined> {
		const current = this.activeRoom;
		if (!current) {
			return undefined;
		}

		try {
			await this.roomService.leaveRoom(current.id);
			this.backendReachable = true;
			this.lastError = undefined;
			await this.clearActiveRoom();
			await this.refreshRooms();
			this.logger.info(`Left room "${current.name}" (${current.roomCode}).`);
			return current;
		} catch (err) {
			this.handleApiError(err);
			throw err;
		}
	}

	public async deleteActiveRoom(): Promise<RoomDetails | undefined> {
		const current = this.activeRoom;
		if (!current) {
			return undefined;
		}

		try {
			await this.roomService.deleteRoom(current.id);
			this.backendReachable = true;
			this.lastError = undefined;
			await this.clearActiveRoom();
			await this.refreshRooms();
			this.logger.info(`Deleted room "${current.name}" (${current.roomCode}).`);
			return current;
		} catch (err) {
			this.handleApiError(err);
			throw err;
		}
	}

	public async updateMemberRole(
		targetUserId: string,
		role: Exclude<RoomRole, 'OWNER'>
	): Promise<void> {
		if (!this.activeRoom) {
			return;
		}
		await this.roomService.updateMemberRole(this.activeRoom.id, targetUserId, role);
		await this.refreshActiveRoom();
	}

	public async removeMember(targetUserId: string): Promise<void> {
		if (!this.activeRoom) {
			return;
		}
		await this.roomService.removeMember(this.activeRoom.id, targetUserId);
		await this.refreshActiveRoom();
	}

	public dispose(): void {
		for (const d of this.disposables) {
			d.dispose();
		}
		this.onDidChangeEmitter.dispose();
	}

	private async setActiveRoom(room: RoomDetails): Promise<void> {
		this.activeRoom = room;
		this.members = await this.roomService.listMembers(room.id);
		await this.context.workspaceState.update(ACTIVE_ROOM_ID_KEY, room.id);
		this.emitSnapshot();
	}

	private async clearActiveRoom(): Promise<void> {
		this.activeRoom = undefined;
		this.members = [];
		await this.context.workspaceState.update(ACTIVE_ROOM_ID_KEY, undefined);
		this.emitSnapshot();
	}

	private extractCodeFromInput(rawInput: string): string {
		const trimmed = rawInput.trim();
		const prefix = 'syncode://join/';
		if (trimmed.toLowerCase().startsWith(prefix)) {
			return trimmed.slice(prefix.length).trim();
		}
		return trimmed;
	}

	private handleApiError(err: unknown): void {
		if (err instanceof ApiError) {
			this.backendReachable = !err.isNetworkError;
			this.lastError = err.message;
		} else {
			this.lastError = err instanceof Error ? err.message : 'Unexpected error.';
		}
		this.emitSnapshot();
	}

	private emitSnapshot(): void {
		this.onDidChangeEmitter.fire(this.getSnapshot());
	}
}
