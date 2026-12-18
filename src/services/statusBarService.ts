import * as vscode from 'vscode';
import { RoomStateService, RoomStateSnapshot } from './roomStateService';
import { SettingsService } from './settingsService';

/**
 * Displays Syncode backend health, authentication, and active room status in the VS Code status bar.
 */
export class StatusBarService implements vscode.Disposable {
	private readonly statusBarItem: vscode.StatusBarItem;
	private readonly disposables: vscode.Disposable[] = [];

	constructor(
		private readonly roomStateService: RoomStateService,
		private readonly settingsService: SettingsService
	) {
		this.statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
		this.statusBarItem.command = 'syncode.openSidebar';

		this.disposables.push(
			this.statusBarItem,
			this.roomStateService.onDidChange((snapshot) => this.render(snapshot)),
			this.settingsService.onDidChange(() => this.render(this.roomStateService.getSnapshot()))
		);

		this.render(this.roomStateService.getSnapshot());
	}

	public render(snapshot: RoomStateSnapshot): void {
		const settings = this.settingsService.getSettings();
		if (!settings.showStatusBarItem) {
			this.statusBarItem.hide();
			return;
		}

		switch (snapshot.connectionStatus) {
			case 'checking':
				this.statusBarItem.text = '$(sync~spin) Syncode: Checking...';
				this.statusBarItem.tooltip = `Checking backend health at ${snapshot.apiBaseUrl}`;
				break;
			case 'backend-unreachable':
				this.statusBarItem.text = '$(error) Syncode: Server Offline';
				this.statusBarItem.tooltip = `Cannot reach ${snapshot.apiBaseUrl}. Click to open sidebar and retry.`;
				break;
			case 'database-unavailable':
				this.statusBarItem.text = '$(warning) Syncode: DB Unavailable';
				this.statusBarItem.tooltip = 'Backend is online, but PostgreSQL is unavailable (503).';
				break;
			case 'session-expired':
				this.statusBarItem.text = '$(key) Syncode: Session Expired';
				this.statusBarItem.tooltip = 'Your session expired. Click to sign in again.';
				break;
			case 'room-api-unavailable':
				this.statusBarItem.text = '$(warning) Syncode: Room API Error';
				this.statusBarItem.tooltip = snapshot.lastError ?? 'Room API error. Click to inspect.';
				break;
			case 'operational':
				this.statusBarItem.text = '$(account) Syncode: Signed Out';
				this.statusBarItem.tooltip = 'Backend & database connected — Click to sign in';
				break;
			case 'authenticated':
				if (snapshot.activeRoom) {
					this.statusBarItem.text = `$(broadcast) Syncode: ${snapshot.activeRoom.name}`;
					this.statusBarItem.tooltip = `Room: ${snapshot.activeRoom.roomCode}\nRole: ${snapshot.activeRoom.currentRole}\nMembers: ${snapshot.activeRoom.memberCount}`;
				} else if (snapshot.user) {
					this.statusBarItem.text = `$(plug) Syncode: @${snapshot.user.username}`;
					this.statusBarItem.tooltip = 'Syncode Connected & Authenticated — Click to open sidebar';
				}
				break;
		}

		this.statusBarItem.show();
	}

	public dispose(): void {
		for (const d of this.disposables) {
			d.dispose();
		}
	}
}
