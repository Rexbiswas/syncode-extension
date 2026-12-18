import * as vscode from 'vscode';
import { SyncodeLogger } from '../utils/logger';

export const SYNCODE_VIEW_ID = 'syncode.sidebarView';

/**
 * Opens and focuses the Syncode sidebar view in the Activity Bar.
 */
export async function openSidebarCommand(logger: SyncodeLogger): Promise<void> {
	try {
		await vscode.commands.executeCommand(`${SYNCODE_VIEW_ID}.focus`);
		logger.info('Opened Syncode sidebar.');
	} catch (err) {
		logger.error('Failed to open Syncode sidebar', err);
		vscode.window.showErrorMessage('Syncode: Could not open the Syncode sidebar.');
	}
}
