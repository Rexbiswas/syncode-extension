import * as vscode from 'vscode';
import { RoomStateService } from '../services/roomStateService';
import { SyncodeLogger } from '../utils/logger';

/**
 * Displays structured information about the currently active backend room.
 */
export async function showRoomInfoCommand(
	roomStateService: RoomStateService,
	logger: SyncodeLogger
): Promise<void> {
	try {
		const activeRoom = roomStateService.getActiveRoom();
		if (!activeRoom) {
			vscode.window.showInformationMessage(
				'Syncode: No active room. Create or join a room first.'
			);
			return;
		}

		const details = [
			`Room Name: ${activeRoom.name}`,
			`Room Code: ${activeRoom.roomCode}`,
			`Room ID: ${activeRoom.id}`,
			`Owner: ${activeRoom.owner.displayName} (@${activeRoom.owner.username})`,
			`Visibility: ${activeRoom.visibility}`,
			`Status: ${activeRoom.status}`,
			`Current Role: ${activeRoom.currentRole}`,
			`Members: ${activeRoom.memberCount}`,
		].join('\n');

		const action = await vscode.window.showInformationMessage(
			'Syncode Room Information',
			{ modal: true, detail: details },
			'Copy Room Code'
		);

		if (action === 'Copy Room Code') {
			await vscode.env.clipboard.writeText(activeRoom.roomCode);
			vscode.window.showInformationMessage(`Copied room code ${activeRoom.roomCode} to clipboard.`);
		}

		logger.info(`Displayed room info for ${activeRoom.roomCode}.`);
	} catch (err) {
		logger.error('Failed to show room information', err);
		vscode.window.showErrorMessage('Syncode: Could not display room information.');
	}
}
