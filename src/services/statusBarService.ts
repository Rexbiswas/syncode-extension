import * as vscode from 'vscode';
import { RoomStateService, RoomStateSnapshot } from './roomStateService';
import { SettingsService } from './settingsService';

/**
 * Displays Syncode authentication and active room status in the VS Code status bar.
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

		if (!snapshot.user) {
			this.statusBarItem.text = '$(account) Syncode: Signed Out';
			this.statusBarItem.tooltip = 'Click to sign in to Syncode';
		} else if (snapshot.activeRoom) {
			this.statusBarItem.text = `$(broadcast) Syncode: ${snapshot.activeRoom.name}`;
			this.statusBarItem.tooltip = `Room: ${snapshot.activeRoom.roomCode}\nRole: ${snapshot.activeRoom.currentRole}\nMembers: ${snapshot.activeRoom.memberCount}\nClick to open Syncode sidebar`;
		} else {
			this.statusBarItem.text = `$(plug) Syncode: @${snapshot.user.username}`;
			this.statusBarItem.tooltip = 'Syncode Connected — Click to open sidebar';
		}

		this.statusBarItem.show();
	}

	public dispose(): void {
		for (const d of this.disposables) {
			d.dispose();
		}
	}
}
