import * as vscode from 'vscode';
import { RoomVisibility } from '../models/room';
import { ApiError } from '../services/apiClient';
import { RoomStateService } from '../services/roomStateService';
import { SettingsService } from '../services/settingsService';
import { SyncodeLogger } from '../utils/logger';
import { validateRoomName } from '../utils/validators';
import { loginCommand } from './authCommands';
import { SYNCODE_VIEW_ID } from './openSidebar';

/**
 * Prompts for room details and creates a real backend-persisted collaboration room.
 */
export async function createRoomCommand(
	roomStateService: RoomStateService,
	settingsService: SettingsService,
	logger: SyncodeLogger
): Promise<void> {
	try {
		if (!roomStateService.getSnapshot().user) {
			const choice = await vscode.window.showInformationMessage(
				'Sign in to Syncode to create a room.',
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

		const roomName = await vscode.window.showInputBox({
			title: 'Syncode: Create Room',
			prompt: 'Enter a name for the collaboration room',
			placeHolder: 'e.g. Frontend Pair Session',
			ignoreFocusOut: true,
			validateInput: (value) => validateRoomName(value),
		});
		if (roomName === undefined) {
			return;
		}

		const description = await vscode.window.showInputBox({
			title: 'Syncode: Room Description (Optional)',
			prompt: 'Optional description for this room',
			placeHolder: 'e.g. Debugging auth middleware (optional)',
			ignoreFocusOut: true,
		});
		if (description === undefined) {
			return;
		}

		const defaultVis = settingsService.getSettings().defaultRoomVisibility;
		const visibilityPick = await vscode.window.showQuickPick(
			[
				{ label: 'INVITE_ONLY', description: 'Users need an invitation code to join' },
				{ label: 'PRIVATE', description: 'Hidden room; invitation code required' },
				{ label: 'PUBLIC', description: 'Any authenticated user with the room code can join' },
			],
			{
				title: 'Syncode: Room Visibility',
				placeHolder: `Select room visibility (default: ${defaultVis})`,
			}
		);
		if (!visibilityPick) {
			return;
		}

		const room = await roomStateService.createRoom(
			roomName,
			description,
			visibilityPick.label as RoomVisibility
		);

		if (settingsService.getSettings().autoOpenSidebar) {
			await vscode.commands.executeCommand(`${SYNCODE_VIEW_ID}.focus`);
		}

		const action = await vscode.window.showInformationMessage(
			`Created room "${room.name}" (Code: ${room.roomCode}).`,
			'Copy Room Code'
		);

		if (action === 'Copy Room Code') {
			await vscode.env.clipboard.writeText(room.roomCode);
			vscode.window.showInformationMessage(`Copied room code ${room.roomCode} to clipboard.`);
		}
	} catch (err) {
		logger.error('Failed to create room', err);
		const message =
			err instanceof ApiError || err instanceof Error ? err.message : 'Unexpected error creating room.';
		vscode.window.showErrorMessage(`Syncode: ${message}`);
	}
}
