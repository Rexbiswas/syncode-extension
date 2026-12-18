import * as vscode from 'vscode';
import { ApiError } from '../services/apiClient';
import { RoomStateService } from '../services/roomStateService';
import { SettingsService } from '../services/settingsService';
import { SyncodeLogger } from '../utils/logger';
import { loginCommand } from './authCommands';
import { SYNCODE_VIEW_ID } from './openSidebar';

/**
 * Prompts for a room ID, room code, invitation code, or syncode://join/... link
 * and joins the room via the backend API.
 */
export async function joinRoomCommand(
	roomStateService: RoomStateService,
	settingsService: SettingsService,
	logger: SyncodeLogger,
	prefilledCode?: string
): Promise<void> {
	try {
		if (!roomStateService.getSnapshot().user) {
			const choice = await vscode.window.showInformationMessage(
				'Sign in to Syncode to join a room.',
				'Sign In'
			);
			if (choice !== 'Sign In') {
				return;
			}
			const signedIn = await loginCommand(roomStateService, logger);
			if (!signedIn) {
				return;
			}
		}

		const inputCode =
			prefilledCode !== undefined
				? prefilledCode
				: await vscode.window.showInputBox({
						title: 'Syncode: Join Room',
						prompt: 'Enter a Room Code (SYNC-...), Invitation Code (INV-...), or syncode://join/... link',
						placeHolder: 'SYNC-XXXX-XXXX or INV-XXXX-XXXX-XXXX',
						ignoreFocusOut: true,
						validateInput: (val) =>
							val.trim().length < 4 ? 'Enter a valid room ID or invitation code.' : undefined,
					});

		if (inputCode === undefined) {
			return;
		}

		const room = await roomStateService.joinByCodeOrInvitation(inputCode);

		if (settingsService.getSettings().autoOpenSidebar) {
			await vscode.commands.executeCommand(`${SYNCODE_VIEW_ID}.focus`);
		}

		vscode.window.showInformationMessage(
			`Joined room "${room.name}" (${room.roomCode}) as ${room.currentRole}.`
		);
	} catch (err) {
		logger.error('Failed to join room', err);
		const message =
			err instanceof ApiError || err instanceof Error ? err.message : 'Unexpected error joining room.';
		vscode.window.showErrorMessage(`Syncode: ${message}`);
	}
}
