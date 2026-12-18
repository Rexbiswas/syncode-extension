import * as assert from 'assert';
import * as vscode from 'vscode';
import { RoomStateService } from '../services/roomStateService';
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
		if (this.store.has(key)) {
			return this.store.get(key) as T;
		}
		return defaultValue;
	}

	public async update(key: string, value: unknown): Promise<void> {
		if (value === undefined) {
			this.store.delete(key);
		} else {
			this.store.set(key, value);
		}
	}
}

function createMockContext(): vscode.ExtensionContext {
	const workspaceState = new InMemoryMemento();
	const globalState = new InMemoryMemento();
	return {
		workspaceState,
		globalState,
	} as unknown as vscode.ExtensionContext;
}

suite('RoomStateService Test Suite', () => {
	test('Creates a mock room with local user and mock participants', async () => {
		const context = createMockContext();
		const settings = new SettingsService();
		const logger = new SyncodeLogger('Syncode Test');
		const service = new RoomStateService(context, settings, logger);

		const room = await service.createMockRoom('Sprint Pairing', 'Debugging API');
		assert.strictEqual(room.name, 'Sprint Pairing');
		assert.strictEqual(room.description, 'Debugging API');
		assert.strictEqual(room.isMock, true);
		assert.strictEqual(room.currentRole, 'host');
		assert.match(room.id, /^SYNC-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

		const localUsers = room.participants.filter((p) => p.isLocalUser);
		const mockUsers = room.participants.filter((p) => p.isMock);
		assert.strictEqual(localUsers.length, 1);
		assert.strictEqual(localUsers[0].isMock, false);
		assert.ok(mockUsers.length >= 1);

		service.dispose();
		settings.dispose();
		logger.dispose();
	});

	test('Persists active room in workspaceState across service reload', async () => {
		const context = createMockContext();
		const settings1 = new SettingsService();
		const logger1 = new SyncodeLogger('Syncode Test');
		const service1 = new RoomStateService(context, settings1, logger1);

		const created = await service1.createMockRoom('Persistent Room');
		service1.dispose();
		settings1.dispose();
		logger1.dispose();

		const settings2 = new SettingsService();
		const logger2 = new SyncodeLogger('Syncode Test');
		const service2 = new RoomStateService(context, settings2, logger2);

		const restored = service2.getActiveRoom();
		assert.ok(restored, 'Active room should be restored from workspaceState');
		assert.strictEqual(restored?.id, created.id);
		assert.strictEqual(restored?.name, 'Persistent Room');
		assert.strictEqual(service2.getRecentRooms().length, 1);

		service2.dispose();
		settings2.dispose();
		logger2.dispose();
	});

	test('Joins a mock room as guest and leaves cleanly', async () => {
		const context = createMockContext();
		const settings = new SettingsService();
		const logger = new SyncodeLogger('Syncode Test');
		const service = new RoomStateService(context, settings, logger);

		const joined = await service.joinMockRoom('sync-ab12-cd34');
		assert.strictEqual(joined.id, 'SYNC-AB12-CD34');
		assert.strictEqual(joined.currentRole, 'guest');
		assert.strictEqual(joined.status, 'mock-joined');

		const left = await service.leaveRoom();
		assert.strictEqual(left?.id, 'SYNC-AB12-CD34');
		assert.strictEqual(service.getActiveRoom(), undefined);

		const secondLeave = await service.leaveRoom();
		assert.strictEqual(secondLeave, undefined);

		service.dispose();
		settings.dispose();
		logger.dispose();
	});

	test('Rejects empty room name and invalid room ID', async () => {
		const context = createMockContext();
		const settings = new SettingsService();
		const logger = new SyncodeLogger('Syncode Test');
		const service = new RoomStateService(context, settings, logger);

		await assert.rejects(() => service.createMockRoom('   '), /cannot be empty/i);
		await assert.rejects(() => service.joinMockRoom('!!bad!!'), /may only contain/i);

		service.dispose();
		settings.dispose();
		logger.dispose();
	});
});
