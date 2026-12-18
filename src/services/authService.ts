import * as vscode from 'vscode';
import { AuthUser } from '../models/room';
import { SyncodeLogger } from '../utils/logger';
import { ApiClient, ApiError } from './apiClient';
import { SessionStorageService } from './sessionStorageService';

interface AuthResponse {
	user: AuthUser;
	sessionToken: string;
	expiresAt: string;
}

interface MeResponse {
	user: AuthUser;
}

export interface RegisterPayload {
	username: string;
	email: string;
	password: string;
	displayName: string;
}

export interface LoginPayload {
	identifier: string;
	password: string;
}

/**
 * Handles user registration, login, logout, and session restoration against the Syncode backend.
 */
export class AuthService implements vscode.Disposable {
	private currentUser: AuthUser | undefined;
	private readonly onDidChangeAuthEmitter = new vscode.EventEmitter<AuthUser | undefined>();

	public readonly onDidChangeAuth = this.onDidChangeAuthEmitter.event;

	constructor(
		private readonly apiClient: ApiClient,
		private readonly sessionStorage: SessionStorageService,
		private readonly logger: SyncodeLogger
	) {
		this.apiClient.setUnauthorizedHandler(async () => {
			await this.handleSessionExpired();
		});
	}

	public getCurrentUser(): AuthUser | undefined {
		return this.currentUser;
	}

	public async register(payload: RegisterPayload): Promise<AuthUser> {
		const res = await this.apiClient.request<AuthResponse>('POST', '/api/auth/register', payload, {
			skipAuth: true,
		});
		await this.sessionStorage.setToken(res.sessionToken);
		this.currentUser = res.user;
		this.logger.info(`Registered and signed in as @${res.user.username}.`);
		this.onDidChangeAuthEmitter.fire(this.currentUser);
		return res.user;
	}

	public async login(payload: LoginPayload): Promise<AuthUser> {
		const res = await this.apiClient.request<AuthResponse>('POST', '/api/auth/login', payload, {
			skipAuth: true,
		});
		await this.sessionStorage.setToken(res.sessionToken);
		this.currentUser = res.user;
		this.logger.info(`Signed in as @${res.user.username}.`);
		this.onDidChangeAuthEmitter.fire(this.currentUser);
		return res.user;
	}

	public async requestPasswordReset(email: string): Promise<string> {
		const res = await this.apiClient.request<{ message: string }>(
			'POST',
			'/api/auth/forgot-password',
			{ email: email.trim().toLowerCase() },
			{ skipAuth: true }
		);
		this.logger.info('Requested password reset instructions.');
		return res.message;
	}

	public async logout(): Promise<void> {
		try {
			const token = await this.sessionStorage.getToken();
			if (token) {
				await this.apiClient.request('POST', '/api/auth/logout');
			}
		} catch (err) {
			this.logger.warn(
				`Logout API call failed (clearing local token anyway): ${err instanceof Error ? err.message : String(err)}`
			);
		} finally {
			await this.sessionStorage.clearToken();
			this.currentUser = undefined;
			this.onDidChangeAuthEmitter.fire(undefined);
			this.logger.info('Signed out of Syncode.');
		}
	}

	public async restoreSession(): Promise<AuthUser | undefined> {
		const token = await this.sessionStorage.getToken();
		if (!token) {
			this.currentUser = undefined;
			return undefined;
		}

		try {
			const res = await this.apiClient.request<MeResponse>('GET', '/api/auth/me');
			this.currentUser = res.user;
			this.onDidChangeAuthEmitter.fire(this.currentUser);
			this.logger.info(`Restored session for @${res.user.username}.`);
			return res.user;
		} catch (err) {
			if (err instanceof ApiError && err.statusCode === 401) {
				await this.sessionStorage.clearToken();
				this.currentUser = undefined;
				this.onDidChangeAuthEmitter.fire(undefined);
				return undefined;
			}
			// Network unavailable: keep token in SecretStorage for later recovery
			this.logger.warn(
				`Could not verify session with backend: ${err instanceof Error ? err.message : String(err)}`
			);
			return undefined;
		}
	}

	public dispose(): void {
		this.onDidChangeAuthEmitter.dispose();
	}

	private async handleSessionExpired(): Promise<void> {
		await this.sessionStorage.clearToken();
		if (this.currentUser !== undefined) {
			this.currentUser = undefined;
			this.onDidChangeAuthEmitter.fire(undefined);
			this.logger.warn('Syncode session expired or was revoked.');
		}
	}
}
