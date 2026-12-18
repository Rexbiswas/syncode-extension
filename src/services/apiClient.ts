import { API_HEALTH_TIMEOUT_MS, API_REQUEST_TIMEOUT_MS } from '../config/apiConfig';
import { SessionStorageService } from './sessionStorageService';
import { SettingsService } from './settingsService';
import { SyncodeLogger } from '../utils/logger';

export interface FieldValidationError {
	field: string;
	message: string;
}

export class ApiError extends Error {
	constructor(
		public readonly statusCode: number,
		public readonly code: string,
		message: string,
		public readonly isNetworkError = false,
		public readonly fieldErrors: FieldValidationError[] = []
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
	message?: string;
	errors?: FieldValidationError[];
	error?: {
		code?: string;
		message?: string;
		errors?: FieldValidationError[];
		details?: Record<string, string[] | undefined>;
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

	public async checkHealth(timeoutMs = API_HEALTH_TIMEOUT_MS): Promise<HealthCheckResult> {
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
		} catch (err) {
			const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
			return {
				backendReachable: false,
				databaseConnected: false,
				status: 'unreachable',
				message: isTimeout
					? `Connection to Syncode backend at ${baseUrl} timed out.`
					: `Cannot reach Syncode backend at ${baseUrl}.`,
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
				signal: AbortSignal.timeout(options?.timeoutMs ?? API_REQUEST_TIMEOUT_MS),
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
			const rawErrors =
				errPayload?.errors ??
				errPayload?.error?.errors ??
				this.flattenDetails(errPayload?.error?.details);
			const fieldErrors = Array.isArray(rawErrors)
				? rawErrors.filter(
						(e): e is FieldValidationError =>
							Boolean(e && typeof e.field === 'string' && typeof e.message === 'string')
					)
				: [];

			const baseMessage =
				errPayload?.error?.message ??
				errPayload?.message ??
				`Request failed with status ${response.status}.`;
			const message =
				fieldErrors.length > 0 && baseMessage.toLowerCase().startsWith('validation failed')
					? fieldErrors.map((e) => `${e.field}: ${e.message}`).join(' ')
					: baseMessage;

			if (response.status === 401 && !options?.skipAuth && this.onUnauthorizedCallback) {
				await this.onUnauthorizedCallback();
			}

			throw new ApiError(response.status, code, message, false, fieldErrors);
		}

		return parsedBody as T;
	}

	private flattenDetails(
		details: Record<string, string[] | undefined> | undefined
	): FieldValidationError[] {
		if (!details || typeof details !== 'object') {
			return [];
		}
		const result: FieldValidationError[] = [];
		for (const [field, messages] of Object.entries(details)) {
			if (Array.isArray(messages)) {
				for (const msg of messages) {
					if (typeof msg === 'string') {
						result.push({ field, message: msg });
					}
				}
			}
		}
		return result;
	}
}
