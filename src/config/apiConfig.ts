export const DEFAULT_API_BASE_URL = 'http://localhost:4000';
export const API_HEALTH_TIMEOUT_MS = 5000;
export const API_REQUEST_TIMEOUT_MS = 10000;

export function normalizeApiBaseUrl(rawUrl: string | undefined): string {
	const trimmed = (rawUrl ?? '').trim().replace(/\/+$/, '');
	return trimmed.length > 0 ? trimmed : DEFAULT_API_BASE_URL;
}
