import * as vscode from 'vscode';
import { AuthUser, RoomDetails, RoomMember, RoomRole, RoomVisibility } from '../models/room';
import { SyncodeLogger } from '../utils/logger';
import { validateRoomName } from '../utils/validators';
import { ApiClient, ApiError } from './apiClient';
import { AuthService, LoginPayload, RegisterPayload } from './authService';
import { InvitationService } from './invitationService';
import { RoomService } from './roomService';
import { SettingsService } from './settingsService';

const ACTIVE_ROOM_ID_KEY = 'syncode.phase2.activeRoomId';

export type ConnectionStatus =
	| 'checking'
	| 'backend-unreachable'
	| 'database-unavailable'
	| 'session-expired'
	| 'room-api-unavailable'
	| 'operational'
	| 'authenticated';

export interface RoomStateSnapshot {
	user: AuthUser | undefined;
	activeRoom: RoomDetails | undefined;
	members: RoomMember[];
	myRooms: RoomDetails[];
	apiBaseUrl: string;
	backendReachable: boolean;
	databaseConnected: boolean;
	connectionStatus: ConnectionStatus;
	lastHealthCheckAt: string | undefined;
	lastError: string | undefined;
}

/**
 * Coordinates authenticated user, backend health, active room, room members, and room list state.
 * Persists only the activeRoomId in workspaceState; session tokens live in VS Code SecretStorage.
 */
export class RoomStateService implements vscode.Disposable {
	private activeRoom: RoomDetails | undefined;
	private members: RoomMember[] = [];
	private myRooms: RoomDetails[] = [];
	private backendReachable = false;
	private databaseConnected = false;
	private connectionStatus: ConnectionStatus = 'checking';
	private lastHealthCheckAt: string | undefined;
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
		private readonly logger: SyncodeLogger,
		private readonly apiClient?: ApiClient
	) {
		this.disposables.push(
			this.authService.onDidChangeAuth((user) => {
				if (!user) {
					this.activeRoom = undefined;
					this.members = [];
					this.myRooms = [];
					void this.context.workspaceState.update(ACTIVE_ROOM_ID_KEY, undefined);
					if (this.backendReachable && this.databaseConnected && this.connectionStatus === 'authenticated') {
						this.connectionStatus = 'operational';
					}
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
			databaseConnected: this.databaseConnected,
			connectionStatus: this.connectionStatus,
			lastHealthCheckAt: this.lastHealthCheckAt,
			lastError: this.lastError,
		};
	}

	public getActiveRoom(): RoomDetails | undefined {
		return this.activeRoom;
	}

	public getMembers(): RoomMember[] {
		return this.members;
	}

	public async checkHealth(): Promise<boolean> {
		if (!this.apiClient) {
			this.backendReachable = true;
			this.databaseConnected = true;
			this.lastHealthCheckAt = new Date().toISOString();
			this.connectionStatus = this.authService.getCurrentUser() ? 'authenticated' : 'operational';
			this.emitSnapshot();
			return true;
		}

		const health = await this.apiClient.checkHealth();
		this.backendReachable = health.backendReachable;
		this.databaseConnected = health.databaseConnected;

		if (!health.backendReachable) {
			this.connectionStatus = 'backend-unreachable';
			this.lastError = health.message;
			this.emitSnapshot();
			return false;
		}

		if (!health.databaseConnected) {
			this.connectionStatus = 'database-unavailable';
			this.lastError = health.message;
			this.emitSnapshot();
			return false;
		}

		this.lastHealthCheckAt = new Date().toISOString();
		this.lastError = undefined;
		this.connectionStatus = this.authService.getCurrentUser() ? 'authenticated' : 'operational';
		this.emitSnapshot();
		return true;
	}

	public async initialize(): Promise<void> {
		const healthy = await this.checkHealth();
		if (!healthy) {
			return;
		}

		const user = await this.authService.restoreSession();
		if (!user) {
			this.connectionStatus = 'operational';
			this.emitSnapshot();
			return;
		}

		this.connectionStatus = 'authenticated';

		try {
			await this.refreshRooms();
		} catch {
			return;
		}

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

	public async retryConnection(): Promise<void> {
		this.connectionStatus = 'checking';
		this.lastError = undefined;
		this.emitSnapshot();
		await this.initialize();
	}

	public async login(payload: LoginPayload): Promise<AuthUser> {
		this.lastError = undefined;
		try {
			const user = await this.authService.login(payload);
			this.backendReachable = true;
			this.databaseConnected = true;
			this.lastHealthCheckAt = new Date().toISOString();
			this.connectionStatus = 'authenticated';
			await this.refreshRooms();
			this.emitSnapshot();
			return user;
		} catch (err) {
			this.handleApiError(err, 'auth');
			throw err;
		}
	}

	public async register(payload: RegisterPayload): Promise<AuthUser> {
		this.lastError = undefined;
		try {
			const user = await this.authService.register(payload);
			this.backendReachable = true;
			this.databaseConnected = true;
			this.lastHealthCheckAt = new Date().toISOString();
			this.connectionStatus = 'authenticated';
			await this.refreshRooms();
			this.emitSnapshot();
			return user;
		} catch (err) {
			this.handleApiError(err, 'auth');
			throw err;
		}
	}

	public async requestPasswordReset(email: string): Promise<string> {
		this.lastError = undefined;
		try {
			const message = await this.authService.requestPasswordReset(email);
			this.backendReachable = true;
			this.emitSnapshot();
			return message;
		} catch (err) {
			this.handleApiError(err, 'auth');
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
		this.connectionStatus =
			this.backendReachable && this.databaseConnected ? 'operational' : this.connectionStatus;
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
			this.databaseConnected = true;
			this.connectionStatus = 'authenticated';
			this.lastError = undefined;
			this.emitSnapshot();
			return this.myRooms;
		} catch (err) {
			this.handleApiError(err, 'room');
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
			this.databaseConnected = true;
			this.connectionStatus = 'authenticated';
			this.lastError = undefined;
			await this.setActiveRoom(room);
			await this.refreshRooms();
			this.logger.info(`Created room "${room.name}" (${room.roomCode}).`);
			return room;
		} catch (err) {
			this.handleApiError(err, 'room');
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
			this.databaseConnected = true;
			this.connectionStatus = 'authenticated';
			this.lastError = undefined;
			await this.setActiveRoom(room);
			await this.refreshRooms();
			this.logger.info(`Joined room "${room.name}" (${room.roomCode}).`);
			return room;
		} catch (err) {
			this.handleApiError(err, 'room');
			throw err;
		}
	}

	public async openRoom(roomIdOrCode: string): Promise<RoomDetails> {
		try {
			const room = await this.roomService.getRoomDetails(roomIdOrCode);
			this.backendReachable = true;
			this.databaseConnected = true;
			this.connectionStatus = 'authenticated';
			this.lastError = undefined;
			await this.setActiveRoom(room);
			return room;
		} catch (err) {
			this.handleApiError(err, 'room');
			throw err;
		}
	}

	public async refreshActiveRoom(): Promise<void> {
		const healthy = await this.checkHealth();
		if (!healthy || !this.activeRoom) {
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
			this.databaseConnected = true;
			this.lastError = undefined;
			await this.clearActiveRoom();
			await this.refreshRooms();
			this.logger.info(`Left room "${current.name}" (${current.roomCode}).`);
			return current;
		} catch (err) {
			this.handleApiError(err, 'room');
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
			this.databaseConnected = true;
			this.lastError = undefined;
			await this.clearActiveRoom();
			await this.refreshRooms();
			this.logger.info(`Deleted room "${current.name}" (${current.roomCode}).`);
			return current;
		} catch (err) {
			this.handleApiError(err, 'room');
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

	private handleApiError(err: unknown, context: 'auth' | 'room'): void {
		if (err instanceof ApiError) {
			if (err.isNetworkError) {
				this.backendReachable = false;
				this.databaseConnected = false;
				this.connectionStatus = 'backend-unreachable';
			} else if (err.statusCode === 503 || err.code === 'DATABASE_UNAVAILABLE') {
				this.backendReachable = true;
				this.databaseConnected = false;
				this.connectionStatus = 'database-unavailable';
			} else if (err.statusCode === 401) {
				this.backendReachable = true;
				this.databaseConnected = true;
				this.connectionStatus = 'session-expired';
			} else if (context === 'room' && err.statusCode >= 500) {
				this.connectionStatus = 'room-api-unavailable';
			}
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
