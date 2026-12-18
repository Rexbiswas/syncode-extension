import { InvitationDetails, RoomDetails, RoomRole } from '../models/room';
import { ApiClient } from './apiClient';

interface CreateInvitationResponse {
	invitation: InvitationDetails;
}

interface InvitationsListResponse {
	invitations: InvitationDetails[];
}

interface AcceptInvitationResponse {
	room: RoomDetails;
}

export class InvitationService {
	constructor(private readonly apiClient: ApiClient) {}

	public async createInvitation(
		roomIdOrCode: string,
		options?: { role?: Exclude<RoomRole, 'OWNER'>; expiresInHours?: number; maxUses?: number | null }
	): Promise<InvitationDetails> {
		const res = await this.apiClient.request<CreateInvitationResponse>(
			'POST',
			`/api/rooms/${encodeURIComponent(roomIdOrCode)}/invitations`,
			options ?? { role: 'EDITOR', expiresInHours: 48 }
		);
		return res.invitation;
	}

	public async listInvitations(roomIdOrCode: string): Promise<InvitationDetails[]> {
		const res = await this.apiClient.request<InvitationsListResponse>(
			'GET',
			`/api/rooms/${encodeURIComponent(roomIdOrCode)}/invitations`
		);
		return res.invitations;
	}

	public async revokeInvitation(roomIdOrCode: string, invitationId: string): Promise<void> {
		await this.apiClient.request(
			'DELETE',
			`/api/rooms/${encodeURIComponent(roomIdOrCode)}/invitations/${encodeURIComponent(invitationId)}`
		);
	}

	public async acceptInvitation(code: string): Promise<RoomDetails> {
		const res = await this.apiClient.request<AcceptInvitationResponse>(
			'POST',
			`/api/invitations/${encodeURIComponent(code.trim().toUpperCase())}/accept`
		);
		return res.room;
	}
}
