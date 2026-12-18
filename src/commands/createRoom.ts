import * as vscode from 'vscode';
import { RoomStateService } from '../services/roomStateService';
import { SettingsService } from '../services/settingsService';
import { SyncodeLogger } from '../utils/logger';
import { validateRoomName } from '../utils/validators';
import { SYNCODE_VIEW_ID } from './openSidebar';

/**
 * Prompts the user for a room name and optional description,
 * then creates a Phase 1 local mock room state.
 */
export async function createRoomCommand(
	roomStateService: RoomStateService,
	settingsService: SettingsService,
	logger: SyncodeLogger
): Promise<void> {
	try {
		const roomName = await vscode.window.showInputBox({
			title: 'Syncode: Create Room (Phase 1 Preview)',
			prompt: 'Enter a name for the local preview room',
			placeHolder: 'e.g. Frontend Pair Session',
			ignoreFocusOut: true,
			validateInput: (value) => validateRoomName(value),
		});

		if (roomName === undefined) {
			return;
		}

		const description = await vscode.window.showInputBox({
			title: 'Syncode: Room Description (Optional)',
			prompt: 'Optional description for this local preview room',
			placeHolder: 'e.g. Debugging auth middleware (optional)',
			ignoreFocusOut: true,
		});

		if (description === undefined) {
			return;
		}

		const room = await roomStateService.createMockRoom(roomName, description);

		if (settingsService.getSettings().autoOpenSidebar) {
			await vscode.commands.executeCommand(`${SYNCODE_VIEW_ID}.focus`);
		}

		const action = await vscode.window.showInformationMessage(
			`Created local preview room "${room.name}" (ID: ${room.id}). Note: This is a Phase 1 mock room; no online room was created.`,
			'Copy Room ID'
		);

		if (action === 'Copy Room ID') {
			await vscode.env.clipboard.writeText(room.id);
			vscode.window.showInformationMessage(`Copied mock room ID ${room.id} to clipboard.`);
		}
	} catch (err) {
		logger.error('Failed to create mock room', err);
		const message = err instanceof Error ? err.message : 'Unexpected error creating room.';
		vscode.window.showErrorMessage(`Syncode: ${message}`);
	}
}
