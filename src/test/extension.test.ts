import * as assert from 'assert';
import * as vscode from 'vscode';

suite('Extension Test Suite', () => {
	vscode.window.showInformationMessage('Start all tests.');

	test('Sample test', () => {
		assert.strictEqual(-1, [1, 2, 3].indexOf(5));
		assert.strictEqual(-1, [1, 2, 3].indexOf(0));
	});

	test('Syncode extension is present and activates cleanly', async () => {
		const extension = vscode.extensions.all.find(
			(ext) => ext.packageJSON?.name === 'syncode'
		);
		assert.ok(extension, 'Syncode extension should be loaded in the test host');
		const api = await extension.activate();
		assert.ok(api, 'Syncode activate() should return extension API');
		assert.ok(api.roomStateService, 'Extension API should expose roomStateService');
	});

	test('All Syncode commands are registered', async () => {
		const commands = await vscode.commands.getCommands(true);
		const expectedCommands = [
			'syncode.helloWorld',
			'syncode.openSidebar',
			'syncode.createRoom',
			'syncode.joinRoom',
			'syncode.leaveRoom',
			'syncode.showRoomInfo',
			'syncode.openSettings',
		];

		for (const cmd of expectedCommands) {
			assert.ok(commands.includes(cmd), `Expected command "${cmd}" to be registered`);
		}
	});
});
