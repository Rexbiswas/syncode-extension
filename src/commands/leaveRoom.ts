import * as vscode from 'vscode';
import { RoomStateService } from '../services/roomStateService';
import { SettingsService } from '../services/settingsService';
import { SyncodeLogger } from '../utils/logger';

/**
 * Exits the currently active mock room, confirming first if local state is unsaved
 * and confirmation is enabled in settings.
 */
export async function leaveRoomCommand(
	roomStateService: RoomStateService,
	settingsService: SettingsService,
	logger: SyncodeLogger
): Promise<void> {
	try {
		const activeRoom = roomStateService.getActiveRoom();
		if (!activeRoom) {
			vscode.window.showWarningMessage('Syncode: There is no active room to leave.');
			return;
		}

		const shouldConfirm =
			settingsService.getSettings().confirmOnLeave && activeRoom.hasUnsavedLocalState;

		if (shouldConfirm) {
			const choice = await vscode.window.showWarningMessage(
				`Leave preview room "${activeRoom.name}" (${activeRoom.id})? Local preview state for this session will be cleared.`,
				{ modal: true },
				'Leave Room'
			);
			if (choice !== 'Leave Room') {
				return;
			}
		}

		await roomStateService.leaveRoom();
		vscode.window.showInformationMessage(`Syncode: Left preview room "${activeRoom.name}".`);
	} catch (err) {
		logger.error('Failed to leave mock room', err);
		const message = err instanceof Error ? err.message : 'Unexpected error leaving room.';
		vscode.window.showErrorMessage(`Syncode: ${message}`);
	}
}
