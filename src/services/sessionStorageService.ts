import * as vscode from 'vscode';

const SESSION_TOKEN_KEY = 'syncode.auth.sessionToken';

/**
 * Stores opaque session credentials in VS Code's encrypted SecretStorage.
 * Never persists tokens in workspaceState, globalState, or webview storage.
 */
export class SessionStorageService {
	constructor(private readonly secrets: vscode.SecretStorage) {}

	public async getToken(): Promise<string | undefined> {
		const token = await this.secrets.get(SESSION_TOKEN_KEY);
		return token && token.trim().length > 0 ? token.trim() : undefined;
	}

	public async setToken(token: string): Promise<void> {
		await this.secrets.store(SESSION_TOKEN_KEY, token);
	}

	public async clearToken(): Promise<void> {
		await this.secrets.delete(SESSION_TOKEN_KEY);
	}
}
