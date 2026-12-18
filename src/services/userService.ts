import { AuthUser } from '../models/room';
import { ApiClient } from './apiClient';

interface UserProfileResponse {
	user: AuthUser;
}

export class UserService {
	constructor(private readonly apiClient: ApiClient) {}

	public async getProfile(): Promise<AuthUser> {
		const res = await this.apiClient.request<UserProfileResponse>('GET', '/api/users/me');
		return res.user;
	}

	public async updateDisplayName(displayName: string): Promise<AuthUser> {
		const res = await this.apiClient.request<UserProfileResponse>('PATCH', '/api/users/me', {
			displayName,
		});
		return res.user;
	}
}
