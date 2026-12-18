import * as vscode from 'vscode';

/**
 * Lightweight logger backed by a VS Code OutputChannel.
 * Never log tokens, secrets, or sensitive user credentials.
 */
export class SyncodeLogger implements vscode.Disposable {
	private readonly channel: vscode.OutputChannel;

	constructor(channelName = 'Syncode') {
		this.channel = vscode.window.createOutputChannel(channelName);
	}

	public info(message: string): void {
		this.write('INFO', message);
	}

	public warn(message: string): void {
		this.write('WARN', message);
	}

	public error(message: string, err?: unknown): void {
		const detail = err instanceof Error ? `: ${err.message}` : err ? `: ${String(err)}` : '';
		this.write('ERROR', `${message}${detail}`);
	}

	public show(preserveFocus = true): void {
		this.channel.show(preserveFocus);
	}

	public dispose(): void {
		this.channel.dispose();
	}

	private write(level: 'INFO' | 'WARN' | 'ERROR', message: string): void {
		const timestamp = new Date().toISOString();
		this.channel.appendLine(`[${timestamp}] [${level}] ${message}`);
	}
}
