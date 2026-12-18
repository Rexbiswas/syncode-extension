import * as vscode from 'vscode';
import { SettingsService } from '../services/settingsService';
import { SyncodeLogger } from '../utils/logger';

/**
 * Opens VS Code settings filtered to Syncode configuration options.
 */
export async function openSettingsCommand(
	settingsService: SettingsService,
	logger: SyncodeLogger
): Promise<void> {
	try {
		await settingsService.openSettings();
		logger.info('Opened Syncode settings.');
	} catch (err) {
		logger.error('Failed to open Syncode settings', err);
		vscode.window.showErrorMessage('Syncode: Could not open Syncode settings.');
	}
}
