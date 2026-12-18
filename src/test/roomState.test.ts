import * as assert from 'assert';
import * as vscode from 'vscode';
import { AuthUser, RoomDetails, RoomMember } from '../models/room';
import { ApiClient } from '../services/apiClient';
import { AuthService } from '../services/authService';
import { InvitationService } from '../services/invitationService';
import { RoomService } from '../services/roomService';
import { RoomStateService } from '../services/roomStateService';
import { SessionStorageService } from '../services/sessionStorageService';
import { SettingsService } from '../services/settingsService';
import { SyncodeLogger } from '../utils/logger';

class InMemoryMemento implements vscode.Memento {
	private readonly store = new Map<string, unknown>();

	public keys(): readonly string[] {
		return Array.from(this.store.keys());
	}

	public get<T>(key: string): T | undefined;
	public get<T>(key: string, defaultValue: T): T;
	public get<T>(key: string, defaultValue?: T): T | undefined {
		return this.store.has(key) ? (this.store.get(key) as T) : defaultValue;
	}

	public async update(key: string, value: unknown): Promise<void> {
		if (value === undefined) {
			this.store.delete(key);
		} else {
			this.store.set(key, value);
		}
	}
}

class InMemorySecretStorage implements vscode.SecretStorage {
	private readonly secrets = new Map<string, string>();
	private readonly emitter = new vscode.EventEmitter<vscode.SecretStorageChangeEvent>();
	public readonly onDidChange = this.emitter.event;

	public async get(key: string): Promise<string | undefined> {
		return this.secrets.get(key);
	}

	public async store(key: string, value: string): Promise<void> {
		this.secrets.set(key, value);
		this.emitter.fire({ key });
	}

	public async delete(key: string): Promise<void> {
		this.secrets.delete(key);
		this.emitter.fire({ key });
	}

	public async keys(): Promise<string[]> {
		return Array.from(this.secrets.keys());
	}
}

function createMockContext(): vscode.ExtensionContext {
	return {
		workspaceState: new InMemoryMemento(),
		globalState: new InMemoryMemento(),
		secrets: new InMemorySecretStorage(),
	} as unknown as vscode.ExtensionContext;
}

suite('Phase 2 RoomStateService & Auth Integration Suite', () => {
	test('Logs in, creates room, recovers session & active room, and leaves cleanly', async () => {
		const context = createMockContext();
		const settings = new SettingsService();
		const logger = new SyncodeLogger('Syncode Test');
		const sessionStorage = new SessionStorageService(context.secrets);

		const sampleUser: AuthUser = {
			id: 'user-1',
			username: 'alice_dev',
			email: 'alice@example.com',
			displayName: 'Alice Dev',
			avatarUrl: null,
			createdAt: new Date().toISOString(),
		};

		const sampleRoom: RoomDetails = {
			id: 'room-1',
			roomCode: 'SYNC-AB12-CD34',
			name: 'Backend Integration',
			description: 'Real room',
			visibility: 'INVITE_ONLY',
			status: 'ACTIVE',
			owner: sampleUser,
			currentRole: 'OWNER',
			memberCount: 1,
			createdAt: new Date().toISOString(),
		};

		const sampleMembers: RoomMember[] = [
			{
				userId: 'user-1',
				username: 'alice_dev',
				displayName: 'Alice Dev',
				avatarUrl: null,
				role: 'OWNER',
				joinedAt: new Date().toISOString(),
				isCurrentUser: true,
			},
		];

		let joinedGuestRoom: RoomDetails | undefined;

		const fakeApiClient = {
			setUnauthorizedHandler: () => undefined,
			request: async <T>(method: string, path: string): Promise<T> => {
				if (method === 'POST' && path === '/api/auth/login') {
					return {
						user: sampleUser,
						sessionToken: 'opaque-test-token',
						expiresAt: new Date(Date.now() + 3600_000).toISOString(),
					} as T;
				}
				if (method === 'GET' && path === '/api/auth/me') {
					return { user: sampleUser } as T;
				}
				if (method === 'POST' && path === '/api/rooms') {
					return { room: sampleRoom } as T;
				}
				if (method === 'GET' && path === '/api/rooms') {
					return { rooms: [sampleRoom] } as T;
				}
				if (method === 'GET' && path === '/api/rooms/room-1') {
					return { room: sampleRoom } as T;
				}
				if (method === 'GET' && path.endsWith('/members')) {
					return { members: sampleMembers } as T;
				}
				if (method === 'POST' && path.startsWith('/api/invitations/')) {
					joinedGuestRoom = { ...sampleRoom, id: 'room-2', currentRole: 'EDITOR' };
					return { room: joinedGuestRoom } as T;
				}
				if (method === 'POST' && path === '/api/rooms/room-2/leave') {
					return { left: true } as T;
				}
				if (method === 'POST' && path === '/api/auth/logout') {
					return { loggedOut: true } as T;
				}
				throw new Error(`Unexpected API call: ${method} ${path}`);
			},
		} as unknown as ApiClient;

		const authService = new AuthService(fakeApiClient, sessionStorage, logger);
		const roomService = new RoomService(fakeApiClient);
		const invitationService = new InvitationService(fakeApiClient);
		const state1 = new RoomStateService(
			context,
			authService,
			roomService,
			invitationService,
			settings,
			logger
		);

		const user = await state1.login({ identifier: 'alice_dev', password: 'Password123' });
		assert.strictEqual(user.username, 'alice_dev');
		assert.strictEqual(await sessionStorage.getToken(), 'opaque-test-token');

		const created = await state1.createRoom('Backend Integration', 'Real room');
		assert.strictEqual(created.roomCode, 'SYNC-AB12-CD34');
		assert.strictEqual(state1.getMembers().length, 1);
		state1.dispose();

		// Simulate extension reload and session + room recovery
		const authService2 = new AuthService(fakeApiClient, sessionStorage, logger);
		const state2 = new RoomStateService(
			context,
			authService2,
			roomService,
			invitationService,
			settings,
			logger
		);
		await state2.initialize();

		assert.strictEqual(state2.getSnapshot().user?.username, 'alice_dev');
		assert.strictEqual(state2.getActiveRoom()?.id, 'room-1');

		// Join via invitation URI and leave
		const joined = await state2.joinByCodeOrInvitation('syncode://join/INV-TEST-1234-5678');
		assert.strictEqual(joined.id, 'room-2');
		await state2.leaveActiveRoom();
		assert.strictEqual(state2.getActiveRoom(), undefined);

		// Logout clears SecretStorage
		await state2.logout();
		assert.strictEqual(await sessionStorage.getToken(), undefined);

		state2.dispose();
		authService.dispose();
		authService2.dispose();
		settings.dispose();
		logger.dispose();
	});

	test('Connection status accurately reflects health checks and 503/network failures', async () => {
		const context = createMockContext();
		const settings = new SettingsService();
		const logger = new SyncodeLogger('Syncode Test');
		const sessionStorage = new SessionStorageService(context.secrets);

		let healthMode: 'ok' | 'degraded' | 'unreachable' = 'unreachable';
		const fakeApiClient = {
			setUnauthorizedHandler: () => undefined,
			checkHealth: async () => {
				if (healthMode === 'unreachable') {
					return {
						backendReachable: false,
						databaseConnected: false,
						status: 'unreachable' as const,
						message: 'Cannot reach Syncode backend.',
					};
				}
				if (healthMode === 'degraded') {
					return {
						backendReachable: true,
						databaseConnected: false,
						status: 'degraded' as const,
						message: 'Database unavailable.',
					};
				}
				return {
					backendReachable: true,
					databaseConnected: true,
					status: 'ok' as const,
				};
			},
			request: async () => {
				throw new Error('Unexpected');
			},
		} as unknown as ApiClient;

		const authService = new AuthService(fakeApiClient, sessionStorage, logger);
		const roomService = new RoomService(fakeApiClient);
		const invitationService = new InvitationService(fakeApiClient);
		const state = new RoomStateService(
			context,
			authService,
			roomService,
			invitationService,
			settings,
			logger,
			fakeApiClient
		);

		await state.initialize();
		assert.strictEqual(state.getSnapshot().connectionStatus, 'backend-unreachable');
		assert.strictEqual(state.getSnapshot().backendReachable, false);

		healthMode = 'degraded';
		await state.retryConnection();
		assert.strictEqual(state.getSnapshot().connectionStatus, 'database-unavailable');
		assert.strictEqual(state.getSnapshot().backendReachable, true);
		assert.strictEqual(state.getSnapshot().databaseConnected, false);

		healthMode = 'ok';
		await state.retryConnection();
		assert.strictEqual(state.getSnapshot().connectionStatus, 'operational');
		assert.ok(state.getSnapshot().lastHealthCheckAt);

		state.dispose();
		authService.dispose();
		settings.dispose();
		logger.dispose();
	});
});
