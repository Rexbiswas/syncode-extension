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

	test('parseWebviewMessage accepts valid Phase 2 messages and rejects malformed ones', () => {
		assert.deepStrictEqual(parseWebviewMessage({ type: 'ready' }), { type: 'ready' });
		assert.deepStrictEqual(
			parseWebviewMessage({
				type: 'login',
				payload: { identifier: 'alice_dev', password: 'Secret123' },
			}),
			{
				type: 'login',
				payload: { identifier: 'alice_dev', password: 'Secret123' },
			}
		);
		assert.deepStrictEqual(
			parseWebviewMessage({
				type: 'updateMemberRole',
				payload: { userId: 'u1', role: 'VIEWER' },
			}),
			{
				type: 'updateMemberRole',
				payload: { userId: 'u1', role: 'VIEWER' },
			}
		);
		assert.deepStrictEqual(
			parseWebviewMessage({ type: 'copyRoomCode', payload: { roomCode: 'SYNC-1234-5678' } }),
			{ type: 'copyRoomCode', payload: { roomCode: 'SYNC-1234-5678' } }
		);
		assert.deepStrictEqual(
			parseWebviewMessage({ type: 'forgotPassword', payload: { email: 'user@example.com' } }),
			{ type: 'forgotPassword', payload: { email: 'user@example.com' } }
		);
		assert.strictEqual(parseWebviewMessage(null), undefined);
		assert.strictEqual(parseWebviewMessage({ type: 'unknownAction' }), undefined);
		assert.strictEqual(
			parseWebviewMessage({
				type: 'updateMemberRole',
				payload: { userId: 'u1', role: 'OWNER' },
			}),
			undefined
		);
	});

	test('Commands handle missing active room gracefully without throwing', async () => {
		const extension = vscode.extensions.all.find(
			(ext) => ext.packageJSON?.name === 'syncode'
		);
		assert.ok(extension);
		await extension.activate();

		await vscode.commands.executeCommand('syncode.showRoomInfo');
		await vscode.commands.executeCommand('syncode.leaveRoom');
		await vscode.commands.executeCommand('syncode.deleteRoom');
	});
});
