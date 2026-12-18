import * as crypto from 'crypto';
import * as vscode from 'vscode';
import { RoomStateService } from '../services/roomStateService';
import { buildWebviewHtml } from '../ui/webview/html';
import { SyncodeLogger } from '../utils/logger';
import { validateRoomId } from '../utils/validators';

export type WebviewMessage =
	| { type: 'ready' }
	| { type: 'createRoom' }
	| { type: 'joinRoom' }
	| { type: 'leaveRoom' }
	| { type: 'showRoomInfo' }
	| { type: 'openSettings' }
	| { type: 'clearRecentRooms' }
	| { type: 'joinRecentRoom'; payload: { roomId: string } }
	| { type: 'copyRoomId'; payload: { roomId: string } };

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
		case 'createRoom':
		case 'joinRoom':
		case 'leaveRoom':
		case 'showRoomInfo':
		case 'openSettings':
		case 'clearRecentRooms':
			return { type: candidate.type };
		case 'joinRecentRoom':
		case 'copyRoomId': {
			if (!candidate.payload || typeof candidate.payload !== 'object') {
				return undefined;
			}
			const payload = candidate.payload as Record<string, unknown>;
			if (typeof payload.roomId !== 'string' || payload.roomId.trim().length === 0) {
				return undefined;
			}
			return {
				type: candidate.type,
				payload: { roomId: payload.roomId.trim() },
			};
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
				case 'createRoom':
					await vscode.commands.executeCommand('syncode.createRoom');
					break;
				case 'joinRoom':
					await vscode.commands.executeCommand('syncode.joinRoom');
					break;
				case 'leaveRoom':
					await vscode.commands.executeCommand('syncode.leaveRoom');
					break;
				case 'showRoomInfo':
					await vscode.commands.executeCommand('syncode.showRoomInfo');
					break;
				case 'openSettings':
					await vscode.commands.executeCommand('syncode.openSettings');
					break;
				case 'clearRecentRooms':
					await this.roomStateService.clearRecentRooms();
					break;
				case 'joinRecentRoom': {
					const idError = validateRoomId(message.payload.roomId);
					if (idError) {
						await this.postError(idError);
						return;
					}
					await vscode.commands.executeCommand('syncode.joinRoom', message.payload.roomId);
					break;
				}
				case 'copyRoomId':
					await vscode.env.clipboard.writeText(message.payload.roomId);
					vscode.window.showInformationMessage(
						`Copied room ID ${message.payload.roomId} to clipboard.`
					);
					break;
			}
		} catch (err) {
			this.logger.error(`Error handling webview message "${message.type}"`, err);
			await this.postError('Could not complete that action. See Syncode output logs for details.');
		}
	}

	private async postError(errorText: string): Promise<void> {
		if (!this.webviewView) {
			return;
		}
		try {
			await this.webviewView.webview.postMessage({
				type: 'error',
				payload: errorText,
			});
		} catch (err) {
			this.logger.error('Failed to post error message to webview', err);
		}
	}
}
