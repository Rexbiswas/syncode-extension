import * as crypto from 'crypto';
import * as vscode from 'vscode';
import { RoomRole } from '../models/room';
import { ApiError, FieldValidationError } from '../services/apiClient';
import { RoomStateService } from '../services/roomStateService';
import { buildWebviewHtml } from '../ui/webview/html';
import { SyncodeLogger } from '../utils/logger';

export type WebviewMessage =
	| { type: 'ready' }
	| { type: 'login'; payload: { identifier: string; password: string } }
	| {
			type: 'register';
			payload: { username: string; email: string; displayName: string; password: string };
	  }
	| { type: 'forgotPassword'; payload: { email: string } }
	| { type: 'logout' }
	| { type: 'createRoom' }
	| { type: 'joinRoom' }
	| { type: 'leaveRoom' }
	| { type: 'deleteRoom' }
	| { type: 'createInvitation' }
	| { type: 'showRoomInfo' }
	| { type: 'openSettings' }
	| { type: 'refreshRooms' }
	| { type: 'refreshActiveRoom' }
	| { type: 'checkHealth' }
	| { type: 'retryConnection' }
	| { type: 'openRoom'; payload: { roomId: string } }
	| { type: 'copyRoomCode'; payload: { roomCode: string } }
	| { type: 'updateMemberRole'; payload: { userId: string; role: Exclude<RoomRole, 'OWNER'> } }
	| { type: 'removeMember'; payload: { userId: string } };

/**
 * Validates and narrows an untrusted message received from the webview.
 * Returns undefined if the message is malformed or unknown.
 */
export function parseWebviewMessage(raw: unknown): WebviewMessage | undefined {
	if (!raw || typeof raw !== 'object') {
		return undefined;
	}

	const candidate = raw as Record<string, unknown>;
	if (typeof candidate.type !== 'string') {
		return undefined;
	}

	switch (candidate.type) {
		case 'ready':
		case 'logout':
		case 'createRoom':
		case 'joinRoom':
		case 'leaveRoom':
		case 'deleteRoom':
		case 'createInvitation':
		case 'showRoomInfo':
		case 'openSettings':
		case 'refreshRooms':
		case 'refreshActiveRoom':
		case 'checkHealth':
		case 'retryConnection':
			return { type: candidate.type };

		case 'login': {
			const p = candidate.payload as Record<string, unknown> | undefined;
			if (
				!p ||
				typeof p.identifier !== 'string' ||
				typeof p.password !== 'string' ||
				p.identifier.trim().length === 0 ||
				p.password.length === 0
			) {
				return undefined;
			}
			return {
				type: 'login',
				payload: { identifier: p.identifier.trim(), password: p.password },
			};
		}

		case 'register': {
			const p = candidate.payload as Record<string, unknown> | undefined;
			if (
				!p ||
				typeof p.username !== 'string' ||
				typeof p.email !== 'string' ||
				typeof p.displayName !== 'string' ||
				typeof p.password !== 'string' ||
				p.username.trim().length === 0 ||
				p.email.trim().length === 0 ||
				p.displayName.trim().length === 0 ||
				p.password.length === 0
			) {
				return undefined;
			}
			return {
				type: 'register',
				payload: {
					username: p.username.trim(),
					email: p.email.trim(),
					displayName: p.displayName.trim(),
					password: p.password,
				},
			};
		}

		case 'forgotPassword': {
			const p = candidate.payload as Record<string, unknown> | undefined;
			if (!p || typeof p.email !== 'string' || p.email.trim().length === 0) {
				return undefined;
			}
			return {
				type: 'forgotPassword',
				payload: { email: p.email.trim() },
			};
		}

		case 'openRoom': {
			const p = candidate.payload as Record<string, unknown> | undefined;
			if (!p || typeof p.roomId !== 'string' || p.roomId.trim().length === 0) {
				return undefined;
			}
			return { type: 'openRoom', payload: { roomId: p.roomId.trim() } };
		}

		case 'copyRoomCode': {
			const p = candidate.payload as Record<string, unknown> | undefined;
			if (!p || typeof p.roomCode !== 'string' || p.roomCode.trim().length === 0) {
				return undefined;
			}
			return { type: 'copyRoomCode', payload: { roomCode: p.roomCode.trim() } };
		}

		case 'updateMemberRole': {
			const p = candidate.payload as Record<string, unknown> | undefined;
			if (
				!p ||
				typeof p.userId !== 'string' ||
				p.userId.trim().length === 0 ||
				(p.role !== 'EDITOR' && p.role !== 'VIEWER')
			) {
				return undefined;
			}
			return {
				type: 'updateMemberRole',
				payload: { userId: p.userId.trim(), role: p.role },
			};
		}

		case 'removeMember': {
			const p = candidate.payload as Record<string, unknown> | undefined;
			if (!p || typeof p.userId !== 'string' || p.userId.trim().length === 0) {
				return undefined;
			}
			return { type: 'removeMember', payload: { userId: p.userId.trim() } };
		}

		default:
			return undefined;
	}
}

/**
 * Provides the Syncode sidebar WebviewView in the VS Code Activity Bar.
 */
export class SyncodeViewProvider implements vscode.WebviewViewProvider, vscode.Disposable {
	private webviewView: vscode.WebviewView | undefined;
	private readonly disposables: vscode.Disposable[] = [];

	constructor(
		private readonly extensionUri: vscode.Uri,
		private readonly roomStateService: RoomStateService,
		private readonly logger: SyncodeLogger
	) {
		this.disposables.push(
			this.roomStateService.onDidChange(() => {
				void this.postState();
			})
		);
	}

	public resolveWebviewView(webviewView: vscode.WebviewView): void {
		this.webviewView = webviewView;

		const mediaRoot = vscode.Uri.joinPath(this.extensionUri, 'media');
		webviewView.webview.options = {
			enableScripts: true,
			localResourceRoots: [mediaRoot],
		};

		const logoUri = webviewView.webview.asWebviewUri(
			vscode.Uri.joinPath(mediaRoot, 'syncode-logo.svg')
		);
		const nonce = crypto.randomBytes(16).toString('hex');
		webviewView.webview.html = buildWebviewHtml(webviewView.webview, logoUri, nonce);

		const messageListener = webviewView.webview.onDidReceiveMessage((rawMessage: unknown) => {
			void this.handleMessage(rawMessage);
		});

		const disposeListener = webviewView.onDidDispose(() => {
			if (this.webviewView === webviewView) {
				this.webviewView = undefined;
			}
			messageListener.dispose();
		});

		this.disposables.push(messageListener, disposeListener);
		void this.postState();
	}

	public async postState(): Promise<boolean> {
		if (!this.webviewView) {
			return false;
		}
		try {
			return await this.webviewView.webview.postMessage({
				type: 'stateUpdate',
				payload: this.roomStateService.getSnapshot(),
			});
		} catch (err) {
			this.logger.error('Failed to post state to Syncode webview', err);
			return false;
		}
	}

	public dispose(): void {
		for (const d of this.disposables) {
			d.dispose();
		}
	}

	private async handleMessage(rawMessage: unknown): Promise<void> {
		const message = parseWebviewMessage(rawMessage);
		if (!message) {
			this.logger.warn('Ignored invalid message received from Syncode webview.');
			await this.postError('Received an invalid UI message.');
			return;
		}

		try {
			switch (message.type) {
				case 'ready':
					await this.postState();
					break;
				case 'login':
					await this.roomStateService.login(message.payload);
					break;
				case 'register':
					await this.roomStateService.register(message.payload);
					break;
				case 'forgotPassword': {
					const resetMsg = await this.roomStateService.requestPasswordReset(
						message.payload.email
					);
					await this.webviewView?.webview.postMessage({
						type: 'forgotPasswordSuccess',
						payload: resetMsg,
					});
					break;
				}
				case 'logout':
					await vscode.commands.executeCommand('syncode.logout');
					break;
				case 'createRoom':
					await vscode.commands.executeCommand('syncode.createRoom');
					break;
				case 'joinRoom':
					await vscode.commands.executeCommand('syncode.joinRoom');
					break;
				case 'leaveRoom':
					await vscode.commands.executeCommand('syncode.leaveRoom');
					break;
				case 'deleteRoom':
					await vscode.commands.executeCommand('syncode.deleteRoom');
					break;
				case 'createInvitation':
					await vscode.commands.executeCommand('syncode.createInvitation');
					break;
				case 'showRoomInfo':
					await vscode.commands.executeCommand('syncode.showRoomInfo');
					break;
				case 'openSettings':
					await vscode.commands.executeCommand('syncode.openSettings');
					break;
				case 'refreshRooms':
					await this.roomStateService.refreshRooms();
					break;
				case 'refreshActiveRoom':
					await this.roomStateService.refreshActiveRoom();
					break;
				case 'checkHealth':
					await this.roomStateService.checkHealth();
					break;
				case 'retryConnection':
					await this.roomStateService.retryConnection();
					break;
				case 'openRoom':
					await this.roomStateService.openRoom(message.payload.roomId);
					break;
				case 'copyRoomCode':
					await vscode.env.clipboard.writeText(message.payload.roomCode);
					vscode.window.showInformationMessage(
						`Copied room code ${message.payload.roomCode} to clipboard.`
					);
					break;
				case 'updateMemberRole':
					await this.roomStateService.updateMemberRole(
						message.payload.userId,
						message.payload.role
					);
					break;
				case 'removeMember':
					await this.roomStateService.removeMember(message.payload.userId);
					break;
			}
		} catch (err) {
			this.logger.error(`Error handling webview message "${message.type}"`, err);
			const msg =
				err instanceof ApiError || err instanceof Error
					? err.message
					: 'Could not complete that action.';
			const fieldErrors = err instanceof ApiError ? err.fieldErrors : [];
			await this.postError(msg, fieldErrors);
		}
	}

	private async postError(
		errorText: string,
		fieldErrors: FieldValidationError[] = []
	): Promise<void> {
		if (!this.webviewView) {
			return;
		}
		try {
			await this.webviewView.webview.postMessage({
				type: 'error',
				payload: {
					message: errorText,
					fieldErrors,
				},
			});
		} catch (err) {
			this.logger.error('Failed to post error message to webview', err);
		}
	}
}
