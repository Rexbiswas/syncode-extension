import * as os from 'os';
import * as vscode from 'vscode';
import { DEFAULT_API_BASE_URL, normalizeApiBaseUrl } from '../config/apiConfig';

export type RoomVisibility = 'PUBLIC' | 'PRIVATE' | 'INVITE_ONLY';

export interface SyncodeSettings {
	apiBaseUrl: string;
	displayName: string;
	defaultRoomVisibility: RoomVisibility;
	confirmOnLeave: boolean;
	showStatusBarItem: boolean;
	autoOpenSidebar: boolean;
}

/**
 * Provides typed access to Syncode extension configuration settings.
 */
export class SettingsService implements vscode.Disposable {
	private static readonly section = 'syncode';
	private readonly onDidChangeEmitter = new vscode.EventEmitter<SyncodeSettings>();
	private readonly configListener: vscode.Disposable;

	public readonly onDidChange = this.onDidChangeEmitter.event;

	constructor() {
		this.configListener = vscode.workspace.onDidChangeConfiguration((event) => {
			if (event.affectsConfiguration(SettingsService.section)) {
				this.onDidChangeEmitter.fire(this.getSettings());
			}
		});
	}

	public getSettings(): SyncodeSettings {
		const config = vscode.workspace.getConfiguration(SettingsService.section);
		const configuredName = config.get<string>('displayName', '').trim();
		const rawVisibility = config.get<string>('defaultRoomVisibility', 'INVITE_ONLY');
		const rawUrl = config.get<string>('apiBaseUrl', DEFAULT_API_BASE_URL);

		return {
			apiBaseUrl: normalizeApiBaseUrl(rawUrl),
			displayName: configuredName || this.getFallbackUsername(),
			defaultRoomVisibility: this.normalizeVisibility(rawVisibility),
			confirmOnLeave: config.get<boolean>('confirmOnLeave', true),
			showStatusBarItem: config.get<boolean>('showStatusBarItem', true),
			autoOpenSidebar: config.get<boolean>('autoOpenSidebar', true),
		};
	}

	public async openSettings(): Promise<void> {
		await vscode.commands.executeCommand('workbench.action.openSettings', 'syncode.');
	}

	public dispose(): void {
		this.configListener.dispose();
		this.onDidChangeEmitter.dispose();
	}

	private normalizeVisibility(raw: string): RoomVisibility {
		const upper = raw.toUpperCase();
		if (upper === 'PUBLIC') {
			return 'PUBLIC';
		}
		if (upper === 'PRIVATE') {
			return 'PRIVATE';
		}
		return 'INVITE_ONLY';
	}

	private getFallbackUsername(): string {
		try {
			const info = os.userInfo();
			if (info.username && info.username.trim().length > 0) {
				return info.username.trim();
			}
		} catch {
			// Ignore OS userInfo errors in restricted environments
		}
		return 'Local Developer';
	}
}
