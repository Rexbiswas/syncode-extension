import * as vscode from 'vscode';
import { RoomStateService, RoomStateSnapshot } from './roomStateService';
import { SettingsService } from './settingsService';

/**
 * Displays the current Syncode Phase 1 room/connection preview state in the VS Code status bar.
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

		if (snapshot.activeRoom) {
			this.statusBarItem.text = `$(broadcast) Syncode: ${snapshot.activeRoom.name} (Mock)`;
			this.statusBarItem.tooltip = `Syncode Phase 1 Preview\nRoom ID: ${snapshot.activeRoom.id}\nRole: ${snapshot.activeRoom.currentRole}\nClick to open Syncode sidebar`;
		} else {
			this.statusBarItem.text = '$(plug) Syncode: Idle';
			this.statusBarItem.tooltip = 'Syncode (Phase 1 Local Preview) — Click to open sidebar';
		}

		this.statusBarItem.show();
	}

	public dispose(): void {
		for (const d of this.disposables) {
			d.dispose();
		}
	}
}
