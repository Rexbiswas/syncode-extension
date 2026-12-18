import * as assert from 'assert';
import * as vscode from 'vscode';
import { parseWebviewMessage } from '../providers/syncodeViewProvider';
import {
	generateMockRoomId,
	getInitials,
	validateRoomId,
	validateRoomName,
} from '../utils/validators';

suite('Validators and Commands Test Suite', () => {
	test('validateRoomName rejects empty, short, and overly long names', () => {
		assert.ok(validateRoomName(''));
		assert.ok(validateRoomName('   '));
		assert.ok(validateRoomName('A'));
		assert.ok(validateRoomName('x'.repeat(61)));
		assert.strictEqual(validateRoomName('Pair Session'), undefined);
	});

	test('validateRoomId validates format and rejects invalid codes', () => {
		assert.ok(validateRoomId(''));
		assert.ok(validateRoomId('AB'));
		assert.ok(validateRoomId('SYNC--1234'));
		assert.ok(validateRoomId('SYNC 1234'));
		assert.strictEqual(validateRoomId('sync-4a8k-9m2p'), undefined);
		assert.strictEqual(validateRoomId(generateMockRoomId()), undefined);
	});

	test('getInitials extracts 1-2 uppercase initials', () => {
		assert.strictEqual(getInitials('Alex Rivera'), 'AR');
		assert.strictEqual(getInitials('Samira'), 'SA');
		assert.strictEqual(getInitials('   '), 'U');
	});

	test('parseWebviewMessage accepts valid messages and rejects malformed ones', () => {
		assert.deepStrictEqual(parseWebviewMessage({ type: 'ready' }), { type: 'ready' });
		assert.deepStrictEqual(
			parseWebviewMessage({ type: 'copyRoomId', payload: { roomId: 'SYNC-1234-5678' } }),
			{ type: 'copyRoomId', payload: { roomId: 'SYNC-1234-5678' } }
		);
		assert.strictEqual(parseWebviewMessage(null), undefined);
		assert.strictEqual(parseWebviewMessage({ type: 'unknownAction' }), undefined);
		assert.strictEqual(parseWebviewMessage({ type: 'joinRecentRoom', payload: {} }), undefined);
	});

	test('Commands handle missing active room and prefilled join flow without throwing', async () => {
		const extension = vscode.extensions.all.find(
			(ext) => ext.packageJSON?.name === 'syncode'
		);
		assert.ok(extension);
		const api = await extension.activate();

		// Ensure clean state before test
		await api.roomStateService.leaveRoom();

		// Should handle missing active room gracefully
		await vscode.commands.executeCommand('syncode.showRoomInfo');
		await vscode.commands.executeCommand('syncode.leaveRoom');
		assert.strictEqual(api.roomStateService.getActiveRoom(), undefined);

		// Join mock room with prefilled ID
		await vscode.commands.executeCommand('syncode.joinRoom', 'SYNC-TEST-9999');
		const active = api.roomStateService.getActiveRoom();
		assert.ok(active, 'Active room should be set after joining mock room');
		assert.strictEqual(active?.id, 'SYNC-TEST-9999');

		// Clean up
		await api.roomStateService.leaveRoom();
	});
});
