import { SessionStorageService } from './sessionStorageService';
import { SettingsService } from './settingsService';
import { SyncodeLogger } from '../utils/logger';

export class ApiError extends Error {
	constructor(
		public readonly statusCode: number,
		public readonly code: string,
		message: string,
		public readonly isNetworkError = false
	) {
		super(message);
		this.name = 'ApiError';
	}
}

export interface HealthCheckResult {
	backendReachable: boolean;
	databaseConnected: boolean;
	status: 'ok' | 'degraded' | 'unreachable';
	message?: string;
}

interface BackendErrorShape {
	error?: {
		code?: string;
		message?: string;
	};
}

/**
 * Typed HTTP client for communicating with the Syncode backend REST API.
 */
export class ApiClient {
	private onUnauthorizedCallback?: () => Promise<void>;

	constructor(
		private readonly settingsService: SettingsService,
		private readonly sessionStorage: SessionStorageService,
		private readonly logger: SyncodeLogger
	) {}

	public setUnauthorizedHandler(handler: () => Promise<void>): void {
		this.onUnauthorizedCallback = handler;
	}

	public async checkHealth(timeoutMs = 5000): Promise<HealthCheckResult> {
		const baseUrl = this.settingsService.getSettings().apiBaseUrl;
		try {
			const response = await fetch(`${baseUrl}/health`, {
				method: 'GET',
				headers: { Accept: 'application/json' },
				signal: AbortSignal.timeout(timeoutMs),
			});

			let data: { status?: string; database?: string } | undefined;
			try {
				data = (await response.json()) as { status?: string; database?: string };
			} catch {
				data = undefined;
			}

			if (response.ok && data?.database === 'connected') {
				return {
					backendReachable: true,
					databaseConnected: true,
					status: 'ok',
				};
			}

			return {
				backendReachable: true,
				databaseConnected: false,
				status: 'degraded',
				message: 'Backend is reachable, but PostgreSQL database is unavailable.',
			};
		} catch {
			return {
				backendReachable: false,
				databaseConnected: false,
				status: 'unreachable',
				message: `Cannot reach Syncode backend at ${baseUrl}.`,
			};
		}
	}

	public async request<T>(
		method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
		path: string,
		body?: unknown,
		options?: { skipAuth?: boolean; timeoutMs?: number }
	): Promise<T> {
		const baseUrl = this.settingsService.getSettings().apiBaseUrl;
		const url = `${baseUrl}${path}`;
		const headers: Record<string, string> = {
			Accept: 'application/json',
		};

		if (body !== undefined) {
			headers['Content-Type'] = 'application/json';
		}

		if (!options?.skipAuth) {
			const token = await this.sessionStorage.getToken();
			if (token) {
				headers.Authorization = `Bearer ${token}`;
			}
		}

		let response: Response;
		try {
			response = await fetch(url, {
				method,
				headers,
				body: body !== undefined ? JSON.stringify(body) : undefined,
				signal: AbortSignal.timeout(options?.timeoutMs ?? 10000),
			});
		} catch (err) {
			this.logger.warn(`Network error calling ${method} ${path}: ${err instanceof Error ? err.message : String(err)}`);
			throw new ApiError(
				0,
				'NETWORK_UNAVAILABLE',
				`Cannot reach Syncode server at ${baseUrl}. Ensure the backend is running.`,
				true
			);
		}

		let parsedBody: unknown = undefined;
		const contentType = response.headers.get('content-type') ?? '';
		if (contentType.includes('application/json')) {
			try {
				parsedBody = await response.json();
			} catch {
				parsedBody = undefined;
			}
		}

		if (!response.ok) {
			const errPayload = parsedBody as BackendErrorShape | undefined;
			const code = errPayload?.error?.code ?? `HTTP_${response.status}`;
			const message =
				errPayload?.error?.message ?? `Request failed with status ${response.status}.`;

			if (response.status === 401 && !options?.skipAuth && this.onUnauthorizedCallback) {
				await this.onUnauthorizedCallback();
			}

			throw new ApiError(response.status, code, message, false);
		}

		return parsedBody as T;
	}
}
