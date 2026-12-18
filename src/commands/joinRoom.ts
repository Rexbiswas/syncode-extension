import * as vscode from 'vscode';
import { RoomStateService } from '../services/roomStateService';
import { SettingsService } from '../services/settingsService';
import { SyncodeLogger } from '../utils/logger';
import { validateRoomId } from '../utils/validators';
import { SYNCODE_VIEW_ID } from './openSidebar';

/**
 * Prompts the user for a room ID or invitation code, validates the format,
 * and opens a Phase 1 mock room preview.
 */
export async function joinRoomCommand(
	roomStateService: RoomStateService,
	settingsService: SettingsService,
	logger: SyncodeLogger,
	prefilledRoomId?: string
): Promise<void> {
	try {
		const inputId =
			prefilledRoomId !== undefined
				? prefilledRoomId
				: await vscode.window.showInputBox({
						title: 'Syncode: Join Room (Phase 1 Preview)',
						prompt: 'Enter a room ID or invitation code (e.g. SYNC-4A8K-9M2P)',
						placeHolder: 'SYNC-XXXX-XXXX',
						ignoreFocusOut: true,
						validateInput: (value) => validateRoomId(value),
					});

		if (inputId === undefined) {
			return;
		}

		const room = await roomStateService.joinMockRoom(inputId);

		if (settingsService.getSettings().autoOpenSidebar) {
			await vscode.commands.executeCommand(`${SYNCODE_VIEW_ID}.focus`);
		}

		vscode.window.showInformationMessage(
			`Opened mock preview for room ${room.id}. Actual remote room joining requires Phase 2 backend implementation.`
		);
	} catch (err) {
		logger.error('Failed to join mock room', err);
		const message = err instanceof Error ? err.message : 'Unexpected error joining room.';
		vscode.window.showErrorMessage(`Syncode: ${message}`);
	}
}
