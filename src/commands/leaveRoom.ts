import * as vscode from 'vscode';
import { ApiError } from '../services/apiClient';
import { RoomStateService } from '../services/roomStateService';
import { SettingsService } from '../services/settingsService';
import { SyncodeLogger } from '../utils/logger';

/**
 * Exits the currently active backend room, or offers room deletion if the user is the OWNER.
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

		if (activeRoom.currentRole === 'OWNER') {
			const choice = await vscode.window.showWarningMessage(
				`You are the owner of "${activeRoom.name}". Owners cannot leave without deleting the room.`,
				{ modal: true },
				'Delete Room'
			);
			if (choice === 'Delete Room') {
				await roomStateService.deleteActiveRoom();
				vscode.window.showInformationMessage(`Syncode: Deleted room "${activeRoom.name}".`);
			}
			return;
		}

		if (settingsService.getSettings().confirmOnLeave) {
			const choice = await vscode.window.showWarningMessage(
				`Leave room "${activeRoom.name}" (${activeRoom.roomCode})?`,
				{ modal: true },
				'Leave Room'
			);
			if (choice !== 'Leave Room') {
				return;
			}
		}

		await roomStateService.leaveActiveRoom();
		vscode.window.showInformationMessage(`Syncode: Left room "${activeRoom.name}".`);
	} catch (err) {
		logger.error('Failed to leave room', err);
		const message =
			err instanceof ApiError || err instanceof Error ? err.message : 'Unexpected error leaving room.';
		vscode.window.showErrorMessage(`Syncode: ${message}`);
	}
}
