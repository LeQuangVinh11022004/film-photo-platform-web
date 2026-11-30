/** Matches backend AccountProfileResponseDTO. */
export type AccountProfile = {
	userId: string;
	fullName: string;
	username: string;
	email: string;
	role: string;
	avatarUrl: string;
	updatedAt: string | null;
};
