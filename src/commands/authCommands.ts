import * as vscode from 'vscode';
import { ApiError } from '../services/apiClient';
import { RoomStateService } from '../services/roomStateService';
import { SyncodeLogger } from '../utils/logger';
import { SYNCODE_VIEW_ID } from './openSidebar';

export async function loginCommand(
	roomStateService: RoomStateService,
	logger: SyncodeLogger
): Promise<boolean> {
	try {
		const identifier = await vscode.window.showInputBox({
			title: 'Syncode: Sign In',
			prompt: 'Enter your username or email address',
			placeHolder: 'username or user@example.com',
			ignoreFocusOut: true,
			validateInput: (val) => (val.trim().length === 0 ? 'Username or email is required.' : undefined),
		});
		if (identifier === undefined) {
			return false;
		}

		const password = await vscode.window.showInputBox({
			title: 'Syncode: Sign In',
			prompt: 'Enter your password',
			password: true,
			ignoreFocusOut: true,
			validateInput: (val) => (val.length === 0 ? 'Password is required.' : undefined),
		});
		if (password === undefined) {
			return false;
		}

		const user = await roomStateService.login({ identifier: identifier.trim(), password });
		await vscode.commands.executeCommand(`${SYNCODE_VIEW_ID}.focus`);
		vscode.window.showInformationMessage(`Syncode: Signed in as ${user.displayName} (@${user.username}).`);
		return true;
	} catch (err) {
		logger.error('Sign in failed', err);
		const msg = err instanceof ApiError ? err.message : 'Could not sign in.';
		vscode.window.showErrorMessage(`Syncode: ${msg}`);
		return false;
	}
}

export async function registerCommand(
	roomStateService: RoomStateService,
	logger: SyncodeLogger
): Promise<boolean> {
	try {
		const username = await vscode.window.showInputBox({
			title: 'Syncode: Register Account (1/4)',
			prompt: 'Choose a username (letters, numbers, _, -)',
			placeHolder: 'e.g. alex_dev',
			ignoreFocusOut: true,
			validateInput: (val) => {
				const trimmed = val.trim();
				if (trimmed.length < 3 || trimmed.length > 32) {
					return 'Username must be between 3 and 32 characters.';
				}
				if (!/^[a-zA-Z0-9_-]+$/.test(trimmed)) {
					return 'Username may only contain letters, numbers, underscores, and hyphens.';
				}
				return undefined;
			},
		});
		if (username === undefined) {
			return false;
		}

		const email = await vscode.window.showInputBox({
			title: 'Syncode: Register Account (2/4)',
			prompt: 'Enter your email address',
			placeHolder: 'alex@example.com',
			ignoreFocusOut: true,
			validateInput: (val) =>
				/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim()) ? undefined : 'Enter a valid email address.',
		});
		if (email === undefined) {
			return false;
		}

		const displayName = await vscode.window.showInputBox({
			title: 'Syncode: Register Account (3/4)',
			prompt: 'Enter your display name',
			placeHolder: 'Alex Rivera',
			ignoreFocusOut: true,
			validateInput: (val) =>
				val.trim().length === 0 ? 'Display name is required.' : undefined,
		});
		if (displayName === undefined) {
			return false;
		}

		const password = await vscode.window.showInputBox({
			title: 'Syncode: Register Account (4/4)',
			prompt: 'Create a strong password (8+ chars, upper, lower, number)',
			password: true,
			ignoreFocusOut: true,
			validateInput: (val) => {
				if (val.length < 8) {
					return 'Password must be at least 8 characters.';
				}
				if (!/[A-Z]/.test(val) || !/[a-z]/.test(val) || !/[0-9]/.test(val)) {
					return 'Password must include uppercase, lowercase, and a number.';
				}
				return undefined;
			},
		});
		if (password === undefined) {
			return false;
		}

		const user = await roomStateService.register({
			username: username.trim(),
			email: email.trim().toLowerCase(),
			displayName: displayName.trim(),
			password,
		});

		await vscode.commands.executeCommand(`${SYNCODE_VIEW_ID}.focus`);
		vscode.window.showInformationMessage(`Syncode: Account created! Signed in as @${user.username}.`);
		return true;
	} catch (err) {
		logger.error('Registration failed', err);
		const msg = err instanceof ApiError ? err.message : 'Could not register account.';
		vscode.window.showErrorMessage(`Syncode: ${msg}`);
		return false;
	}
}

export async function logoutCommand(
	roomStateService: RoomStateService,
	logger: SyncodeLogger
): Promise<void> {
	try {
		await roomStateService.logout();
		vscode.window.showInformationMessage('Syncode: Signed out.');
	} catch (err) {
		logger.error('Logout failed', err);
		vscode.window.showErrorMessage('Syncode: Failed to sign out cleanly.');
	}
}
