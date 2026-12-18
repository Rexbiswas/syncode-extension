import * as vscode from 'vscode';
import { RoomStateService } from '../services/roomStateService';
import { SyncodeLogger } from '../utils/logger';

/**
 * Displays structured information about the currently active Phase 1 mock room.
 */
export async function showRoomInfoCommand(
	roomStateService: RoomStateService,
	logger: SyncodeLogger
): Promise<void> {
	try {
		const activeRoom = roomStateService.getActiveRoom();
		if (!activeRoom) {
			vscode.window.showInformationMessage(
				'Syncode: No active room. Create or join a preview room first.'
			);
			return;
		}

		const statusLabel =
			activeRoom.status === 'mock-active' ? 'Active (Local Mock)' : 'Joined (Local Mock)';
		const participantCount = activeRoom.participants.length;
		const mockCount = activeRoom.participants.filter((p) => p.isMock).length;

		const details = [
			`Room Name: ${activeRoom.name}`,
			`Room ID: ${activeRoom.id}`,
			`Owner: ${activeRoom.owner}`,
			`Status: ${statusLabel}`,
			`Current Role: ${activeRoom.currentRole}`,
			`Participants: ${participantCount} total (${mockCount} mock preview)`,
		].join('\n');

		const action = await vscode.window.showInformationMessage(
			'Syncode Room Information (Phase 1 Preview)',
			{ modal: true, detail: details },
			'Copy Room ID'
		);

		if (action === 'Copy Room ID') {
			await vscode.env.clipboard.writeText(activeRoom.id);
			vscode.window.showInformationMessage(`Copied room ID ${activeRoom.id} to clipboard.`);
		}

		logger.info(`Displayed room info for ${activeRoom.id}.`);
	} catch (err) {
		logger.error('Failed to show room information', err);
		vscode.window.showErrorMessage('Syncode: Could not display room information.');
	}
}
