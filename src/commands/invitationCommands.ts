import * as vscode from 'vscode';
import { ApiError } from '../services/apiClient';
import { InvitationService } from '../services/invitationService';
import { RoomStateService } from '../services/roomStateService';
import { SyncodeLogger } from '../utils/logger';

export async function createInvitationCommand(
	roomStateService: RoomStateService,
	invitationService: InvitationService,
	logger: SyncodeLogger
): Promise<void> {
	const activeRoom = roomStateService.getActiveRoom();
	if (!activeRoom) {
		vscode.window.showWarningMessage('Syncode: Join or create a room before creating an invitation.');
		return;
	}

	try {
		const rolePick = await vscode.window.showQuickPick(
			[
				{ label: 'EDITOR', description: 'Can view room and participate in future editing' },
				{ label: 'VIEWER', description: 'Read-only access to room and members' },
			],
			{
				title: `Syncode: Invite Collaborator to "${activeRoom.name}"`,
				placeHolder: 'Select role for the invitation',
			}
		);
		if (!rolePick) {
			return;
		}

		const role = rolePick.label as 'EDITOR' | 'VIEWER';
		const invitation = await invitationService.createInvitation(activeRoom.id, {
			role,
			expiresInHours: 48,
		});

		const code = invitation.code ?? invitation.codePrefix;
		const choice = await vscode.window.showInformationMessage(
			`Invitation created (${role}): ${code}`,
			'Copy Code',
			'Copy Link'
		);

		if (choice === 'Copy Code') {
			await vscode.env.clipboard.writeText(code);
			vscode.window.showInformationMessage(`Copied invitation code ${code} to clipboard.`);
		} else if (choice === 'Copy Link' && invitation.proposedUri) {
			await vscode.env.clipboard.writeText(invitation.proposedUri);
			vscode.window.showInformationMessage(`Copied invitation link ${invitation.proposedUri} to clipboard.`);
		}

		logger.info(`Created ${role} invitation for room ${activeRoom.roomCode}.`);
	} catch (err) {
		logger.error('Failed to create invitation', err);
		const msg = err instanceof ApiError ? err.message : 'Could not create invitation.';
		vscode.window.showErrorMessage(`Syncode: ${msg}`);
	}
}

export async function deleteRoomCommand(
	roomStateService: RoomStateService,
	logger: SyncodeLogger
): Promise<void> {
	const activeRoom = roomStateService.getActiveRoom();
	if (!activeRoom) {
		vscode.window.showWarningMessage('Syncode: No active room selected to delete.');
		return;
	}

	const confirm = await vscode.window.showWarningMessage(
		`Permanently delete room "${activeRoom.name}" (${activeRoom.roomCode})? This removes all memberships and invitations.`,
		{ modal: true },
		'Delete Room'
	);
	if (confirm !== 'Delete Room') {
		return;
	}

	try {
		await roomStateService.deleteActiveRoom();
		vscode.window.showInformationMessage(`Syncode: Deleted room "${activeRoom.name}".`);
	} catch (err) {
		logger.error('Failed to delete room', err);
		const msg = err instanceof ApiError ? err.message : 'Could not delete room.';
		vscode.window.showErrorMessage(`Syncode: ${msg}`);
	}
}
