import * as vscode from 'vscode';
import { Participant } from '../models/participant';
import { MockRoom, RecentRoomSummary } from '../models/room';
import { SettingsService } from './settingsService';
import { SyncodeLogger } from '../utils/logger';
import {
	generateMockRoomId,
	getInitials,
	normalizeRoomId,
	validateRoomId,
	validateRoomName,
} from '../utils/validators';

const ACTIVE_ROOM_KEY = 'syncode.phase1.activeMockRoom';
const RECENT_ROOMS_KEY = 'syncode.phase1.recentMockRooms';
const MAX_RECENT_ROOMS = 6;

export interface RoomStateSnapshot {
	activeRoom: MockRoom | undefined;
	recentRooms: RecentRoomSummary[];
	localDisplayName: string;
}

/**
 * Manages Phase 1 local mock room state using VS Code workspaceState and globalState.
 * This service intentionally does not connect to any backend, WebSocket, or sync engine.
 */
export class RoomStateService implements vscode.Disposable {
	private readonly onDidChangeEmitter = new vscode.EventEmitter<RoomStateSnapshot>();
	private readonly settingsListener: vscode.Disposable;

	public readonly onDidChange = this.onDidChangeEmitter.event;

	constructor(
		private readonly context: vscode.ExtensionContext,
		private readonly settingsService: SettingsService,
		private readonly logger: SyncodeLogger
	) {
		this.settingsListener = this.settingsService.onDidChange(() => {
			this.emitSnapshot();
		});
	}

	public getSnapshot(): RoomStateSnapshot {
		return {
			activeRoom: this.getActiveRoom(),
			recentRooms: this.getRecentRooms(),
			localDisplayName: this.settingsService.getSettings().displayName,
		};
	}

	public getActiveRoom(): MockRoom | undefined {
		const stored = this.context.workspaceState.get<MockRoom>(ACTIVE_ROOM_KEY);
		if (!stored || !stored.id || !stored.name || stored.isMock !== true) {
			return undefined;
		}
		return stored;
	}

	public getRecentRooms(): RecentRoomSummary[] {
		const stored = this.context.globalState.get<RecentRoomSummary[]>(RECENT_ROOMS_KEY);
		if (!Array.isArray(stored)) {
			return [];
		}
		return stored.filter((item) => Boolean(item && item.id && item.name && item.isMock === true));
	}

	public async createMockRoom(rawName: string, rawDescription = ''): Promise<MockRoom> {
		const nameError = validateRoomName(rawName);
		if (nameError) {
			throw new Error(nameError);
		}

		const name = rawName.trim();
		const description = rawDescription.trim();
		const localName = this.settingsService.getSettings().displayName;
		const roomId = generateMockRoomId();

		const room: MockRoom = {
			id: roomId,
			name,
			description,
			owner: localName,
			status: 'mock-active',
			currentRole: 'host',
			participants: this.buildMockParticipants(localName, 'host'),
			sharedWorkspace: this.buildWorkspacePreview(),
			createdAt: new Date().toISOString(),
			hasUnsavedLocalState: true,
			isMock: true,
		};

		await this.saveActiveRoom(room);
		await this.recordRecentRoom(room);
		this.logger.info(`Created Phase 1 mock room "${room.name}" (${room.id}).`);
		this.emitSnapshot();
		return room;
	}

	public async joinMockRoom(rawRoomId: string): Promise<MockRoom> {
		const idError = validateRoomId(rawRoomId);
		if (idError) {
			throw new Error(idError);
		}

		const roomId = normalizeRoomId(rawRoomId);
		const localName = this.settingsService.getSettings().displayName;
		const existingRecent = this.getRecentRooms().find((item) => item.id === roomId);

		const room: MockRoom = {
			id: roomId,
			name: existingRecent?.name ?? `Preview Room (${roomId})`,
			description:
				existingRecent?.description ||
				'Phase 1 mock joined room preview. Real room joining requires Phase 2 backend.',
			owner: 'Alex Rivera (Mock Host)',
			status: 'mock-joined',
			currentRole: 'guest',
			participants: this.buildMockParticipants(localName, 'guest'),
			sharedWorkspace: this.buildWorkspacePreview(),
			createdAt: new Date().toISOString(),
			hasUnsavedLocalState: true,
			isMock: true,
		};

		await this.saveActiveRoom(room);
		await this.recordRecentRoom(room);
		this.logger.info(`Opened Phase 1 mock joined room (${room.id}).`);
		this.emitSnapshot();
		return room;
	}

	public async leaveRoom(): Promise<MockRoom | undefined> {
		const current = this.getActiveRoom();
		if (!current) {
			return undefined;
		}

		await this.context.workspaceState.update(ACTIVE_ROOM_KEY, undefined);
		this.logger.info(`Left Phase 1 mock room "${current.name}" (${current.id}).`);
		this.emitSnapshot();
		return current;
	}

	public async markUnsavedLocalState(dirty: boolean): Promise<void> {
		const current = this.getActiveRoom();
		if (!current) {
			return;
		}
		const updated: MockRoom = {
			...current,
			hasUnsavedLocalState: dirty,
		};
		await this.saveActiveRoom(updated);
		this.emitSnapshot();
	}

	public async clearRecentRooms(): Promise<void> {
		await this.context.globalState.update(RECENT_ROOMS_KEY, []);
		this.logger.info('Cleared Phase 1 recent mock rooms list.');
		this.emitSnapshot();
	}

	public dispose(): void {
		this.settingsListener.dispose();
		this.onDidChangeEmitter.dispose();
	}

	private async saveActiveRoom(room: MockRoom): Promise<void> {
		await this.context.workspaceState.update(ACTIVE_ROOM_KEY, room);
	}

	private async recordRecentRoom(room: MockRoom): Promise<void> {
		const entry: RecentRoomSummary = {
			id: room.id,
			name: room.name,
			description: room.description,
			lastVisitedAt: new Date().toISOString(),
			role: room.currentRole,
			isMock: true,
		};

		const existing = this.getRecentRooms().filter((item) => item.id !== room.id);
		const next = [entry, ...existing].slice(0, MAX_RECENT_ROOMS);
		await this.context.globalState.update(RECENT_ROOMS_KEY, next);
	}

	private buildMockParticipants(localName: string, localRole: 'host' | 'guest'): Participant[] {
		const localUser: Participant = {
			id: 'local-user',
			displayName: localName,
			initials: getInitials(localName),
			role: localRole,
			presence: 'online',
			isLocalUser: true,
			isMock: false,
			activeFile: this.getActiveEditorFileName(),
		};

		if (localRole === 'host') {
			return [
				localUser,
				{
					id: 'mock-participant-1',
					displayName: 'Alex Rivera (Mock)',
					initials: 'AR',
					role: 'guest',
					presence: 'online',
					isLocalUser: false,
					isMock: true,
					activeFile: 'src/extension.ts',
				},
				{
					id: 'mock-participant-2',
					displayName: 'Samira Chen (Mock)',
					initials: 'SC',
					role: 'guest',
					presence: 'idle',
					isLocalUser: false,
					isMock: true,
				},
			];
		}

		return [
			{
				id: 'mock-host-1',
				displayName: 'Alex Rivera (Mock)',
				initials: 'AR',
				role: 'host',
				presence: 'online',
				isLocalUser: false,
				isMock: true,
				activeFile: 'src/extension.ts',
			},
			localUser,
			{
				id: 'mock-participant-2',
				displayName: 'Samira Chen (Mock)',
				initials: 'SC',
				role: 'guest',
				presence: 'idle',
				isLocalUser: false,
				isMock: true,
			},
		];
	}

	private buildWorkspacePreview(): MockRoom['sharedWorkspace'] {
		const folders = vscode.workspace.workspaceFolders ?? [];
		return folders.map((folder) => ({
			name: folder.name,
			path: folder.uri.fsPath,
			type: 'folder',
			access: 'read-write',
		}));
	}

	private getActiveEditorFileName(): string | undefined {
		const editor = vscode.window.activeTextEditor;
		if (!editor) {
			return undefined;
		}
		return vscode.workspace.asRelativePath(editor.document.uri, false);
	}

	private emitSnapshot(): void {
		this.onDidChangeEmitter.fire(this.getSnapshot());
	}
}
