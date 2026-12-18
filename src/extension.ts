import * as vscode from 'vscode';
import { createRoomCommand } from './commands/createRoom';
import { joinRoomCommand } from './commands/joinRoom';
import { leaveRoomCommand } from './commands/leaveRoom';
import { openSettingsCommand } from './commands/openSettings';
import { openSidebarCommand, SYNCODE_VIEW_ID } from './commands/openSidebar';
import { showRoomInfoCommand } from './commands/showRoomInfo';
import { SyncodeViewProvider } from './providers/syncodeViewProvider';
import { RoomStateService } from './services/roomStateService';
import { SettingsService } from './services/settingsService';
import { StatusBarService } from './services/statusBarService';
import { SyncodeLogger } from './utils/logger';

export interface SyncodeExtensionApi {
	roomStateService: RoomStateService;
	settingsService: SettingsService;
	logger: SyncodeLogger;
}

export function activate(context: vscode.ExtensionContext): SyncodeExtensionApi {
	const logger = new SyncodeLogger('Syncode');
	const settingsService = new SettingsService();
	const roomStateService = new RoomStateService(context, settingsService, logger);
	const statusBarService = new StatusBarService(roomStateService, settingsService);
	const viewProvider = new SyncodeViewProvider(context.extensionUri, roomStateService, logger);

	logger.info('Syncode Phase 1 extension foundation activated.');

	// Preserve starter Hello World command
	const helloWorldDisposable = vscode.commands.registerCommand('syncode.helloWorld', () => {
		vscode.window.showInformationMessage('Hello World from Syncode!');
	});

	const openSidebarDisposable = vscode.commands.registerCommand('syncode.openSidebar', () =>
		openSidebarCommand(logger)
	);

	const createRoomDisposable = vscode.commands.registerCommand('syncode.createRoom', () =>
		createRoomCommand(roomStateService, settingsService, logger)
	);

	const joinRoomDisposable = vscode.commands.registerCommand(
		'syncode.joinRoom',
		(prefilledRoomId?: string) =>
			joinRoomCommand(roomStateService, settingsService, logger, prefilledRoomId)
	);

	const leaveRoomDisposable = vscode.commands.registerCommand('syncode.leaveRoom', () =>
		leaveRoomCommand(roomStateService, settingsService, logger)
	);

	const showRoomInfoDisposable = vscode.commands.registerCommand('syncode.showRoomInfo', () =>
		showRoomInfoCommand(roomStateService, logger)
	);

	const openSettingsDisposable = vscode.commands.registerCommand('syncode.openSettings', () =>
		openSettingsCommand(settingsService, logger)
	);

	const webviewDisposable = vscode.window.registerWebviewViewProvider(
		SYNCODE_VIEW_ID,
		viewProvider,
		{
			webviewOptions: {
				retainContextWhenHidden: true,
			},
		}
	);

	context.subscriptions.push(
		logger,
		settingsService,
		roomStateService,
		statusBarService,
		viewProvider,
		webviewDisposable,
		helloWorldDisposable,
		openSidebarDisposable,
		createRoomDisposable,
		joinRoomDisposable,
		leaveRoomDisposable,
		showRoomInfoDisposable,
		openSettingsDisposable
	);

	return {
		roomStateService,
		settingsService,
		logger,
	};
}

export function deactivate(): void {
	// All disposables are registered on context.subscriptions and cleaned up by VS Code.
}
