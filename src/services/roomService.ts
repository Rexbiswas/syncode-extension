import { RoomDetails, RoomMember, RoomRole, RoomVisibility } from '../models/room';
import { ApiClient } from './apiClient';

interface RoomResponse {
	room: RoomDetails;
}

interface RoomsListResponse {
	rooms: RoomDetails[];
}

interface MembersResponse {
	members: RoomMember[];
}

interface MemberResponse {
	member: RoomMember;
}

export interface CreateRoomPayload {
	name: string;
	description?: string;
	visibility?: RoomVisibility;
	workspaceMetadata?: {
		folders?: Array<{ name: string }>;
	};
}

export class RoomService {
	constructor(private readonly apiClient: ApiClient) {}

	public async createRoom(payload: CreateRoomPayload): Promise<RoomDetails> {
		const res = await this.apiClient.request<RoomResponse>('POST', '/api/rooms', payload);
		return res.room;
	}

	public async listRooms(): Promise<RoomDetails[]> {
		const res = await this.apiClient.request<RoomsListResponse>('GET', '/api/rooms');
		return res.rooms;
	}

	public async getRoomDetails(roomIdOrCode: string): Promise<RoomDetails> {
		const res = await this.apiClient.request<RoomResponse>(
			'GET',
			`/api/rooms/${encodeURIComponent(roomIdOrCode)}`
		);
		return res.room;
	}

	public async joinRoom(roomIdOrCode: string, invitationCode?: string): Promise<RoomDetails> {
		const res = await this.apiClient.request<RoomResponse>(
			'POST',
			`/api/rooms/${encodeURIComponent(roomIdOrCode)}/join`,
			invitationCode ? { invitationCode } : {}
		);
		return res.room;
	}

	public async leaveRoom(roomIdOrCode: string): Promise<void> {
		await this.apiClient.request(
			'POST',
			`/api/rooms/${encodeURIComponent(roomIdOrCode)}/leave`
		);
	}

	public async deleteRoom(roomIdOrCode: string): Promise<void> {
		await this.apiClient.request(
			'DELETE',
			`/api/rooms/${encodeURIComponent(roomIdOrCode)}`
		);
	}

	public async listMembers(roomIdOrCode: string): Promise<RoomMember[]> {
		const res = await this.apiClient.request<MembersResponse>(
			'GET',
			`/api/rooms/${encodeURIComponent(roomIdOrCode)}/members`
		);
		return res.members;
	}

	public async updateMemberRole(
		roomIdOrCode: string,
		targetUserId: string,
		role: Exclude<RoomRole, 'OWNER'>
	): Promise<RoomMember> {
		const res = await this.apiClient.request<MemberResponse>(
			'PATCH',
			`/api/rooms/${encodeURIComponent(roomIdOrCode)}/members/${encodeURIComponent(targetUserId)}`,
			{ role }
		);
		return res.member;
	}

	public async removeMember(roomIdOrCode: string, targetUserId: string): Promise<void> {
		await this.apiClient.request(
			'DELETE',
			`/api/rooms/${encodeURIComponent(roomIdOrCode)}/members/${encodeURIComponent(targetUserId)}`
		);
	}
}
