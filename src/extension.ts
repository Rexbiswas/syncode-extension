import * as vscode from 'vscode';
import { loginCommand, logoutCommand, registerCommand } from './commands/authCommands';
import { createRoomCommand } from './commands/createRoom';
import { createInvitationCommand, deleteRoomCommand } from './commands/invitationCommands';
import { joinRoomCommand } from './commands/joinRoom';
import { leaveRoomCommand } from './commands/leaveRoom';
import { openSettingsCommand } from './commands/openSettings';
import { openSidebarCommand, SYNCODE_VIEW_ID } from './commands/openSidebar';
import { showRoomInfoCommand } from './commands/showRoomInfo';
import { SyncodeViewProvider } from './providers/syncodeViewProvider';
import { ApiClient } from './services/apiClient';
import { AuthService } from './services/authService';
import { InvitationService } from './services/invitationService';
import { RoomService } from './services/roomService';
import { RoomStateService } from './services/roomStateService';
import { SessionStorageService } from './services/sessionStorageService';
import { SettingsService } from './services/settingsService';
import { StatusBarService } from './services/statusBarService';
import { UserService } from './services/userService';
import { SyncodeLogger } from './utils/logger';

export interface SyncodeExtensionApi {
	roomStateService: RoomStateService;
	settingsService: SettingsService;
	authService: AuthService;
	userService: UserService;
	roomService: RoomService;
	invitationService: InvitationService;
	sessionStorage: SessionStorageService;
	logger: SyncodeLogger;
}

export function activate(context: vscode.ExtensionContext): SyncodeExtensionApi {
	const logger = new SyncodeLogger('Syncode');
	const settingsService = new SettingsService();
	const sessionStorage = new SessionStorageService(context.secrets);
	const apiClient = new ApiClient(settingsService, sessionStorage, logger);
	const authService = new AuthService(apiClient, sessionStorage, logger);
	const userService = new UserService(apiClient);
	const roomService = new RoomService(apiClient);
	const invitationService = new InvitationService(apiClient);
	const roomStateService = new RoomStateService(
		context,
		authService,
		roomService,
		invitationService,
		settingsService,
		logger,
		apiClient
	);
	const statusBarService = new StatusBarService(roomStateService, settingsService);
	const viewProvider = new SyncodeViewProvider(context.extensionUri, roomStateService, logger);

	logger.info('Syncode Phase 2 extension activated.');

	// Restore session & active room in background
	void roomStateService.initialize();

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
		(prefilledCode?: string) =>
			joinRoomCommand(roomStateService, settingsService, logger, prefilledCode)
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

	const loginDisposable = vscode.commands.registerCommand('syncode.login', () =>
		loginCommand(roomStateService, logger)
	);

	const registerDisposable = vscode.commands.registerCommand('syncode.register', () =>
		registerCommand(roomStateService, logger)
	);

	const logoutDisposable = vscode.commands.registerCommand('syncode.logout', () =>
		logoutCommand(roomStateService, logger)
	);

	const createInvitationDisposable = vscode.commands.registerCommand(
		'syncode.createInvitation',
		() => createInvitationCommand(roomStateService, invitationService, logger)
	);

	const deleteRoomDisposable = vscode.commands.registerCommand('syncode.deleteRoom', () =>
		deleteRoomCommand(roomStateService, logger)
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
		authService,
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
		openSettingsDisposable,
		loginDisposable,
		registerDisposable,
		logoutDisposable,
		createInvitationDisposable,
		deleteRoomDisposable
	);

	return {
		roomStateService,
		settingsService,
		authService,
		userService,
		roomService,
		invitationService,
		sessionStorage,
		logger,
	};
}

export function deactivate(): void {
	// All disposables are registered on context.subscriptions and cleaned up by VS Code.
}
