export type AdminLoginRequest = {
	username: string;
	password: string;
};

export type ForgotPasswordRequest = {
	email: string;
};

export type ResetPasswordRequest = {
	token: string;
	newPassword: string;
};

export type AuthMessageResponse = {
	message: string;
};

export type RegisterPhotographerRequest = {
	fullName: string;
	username: string;
	email: string;
	password: string;
};

export type AdminRegisterProviderRequest = {
	fullName: string;
	username: string;
	email: string;
	password: string;
	businessName: string;
	description: string;
	address: string;
	phone: string;
};

/** Matches backend LoginUserResponseDTO. */
export type AdminSessionUser = {
	userId: string;
	fullName: string;
	username: string;
	email: string;
	role: string;
	status: string;
	avatarUrl?: string;
	createdAt: string;
};

/** Matches backend LoginResponseDTO. */
export type AdminLoginResponse = {
	success: boolean;
	message: string;
	token: string | null;
	expiresAtUtc: string | null;
	user: AdminSessionUser | null;
};

export type AdminRegisterProviderResponse = {
	userId?: string;
	fullName?: string;
	email?: string;
	role?: string;
	status?: string;
	providerApprovalStatus?: string;
	createdAt?: string;
	success?: boolean;
	message?: string;
	providerId?: string | null;
};
