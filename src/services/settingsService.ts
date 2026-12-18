import * as os from 'os';
import * as vscode from 'vscode';

export type RoomVisibility = 'private' | 'invite-only';

export interface SyncodeSettings {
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
		const visibility = config.get<RoomVisibility>('defaultRoomVisibility', 'invite-only');

		return {
			displayName: configuredName || this.getFallbackUsername(),
			defaultRoomVisibility: visibility === 'private' ? 'private' : 'invite-only',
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
