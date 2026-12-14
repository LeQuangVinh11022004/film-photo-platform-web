export type AdminLoginRequest = {
	username: string;
	password: string;
};

export type ForgotPasswordRequest = {
	email: string;
};

export type ResetPasswordRequest = {
	email: string;
	otp: string;
	newPassword: string;
};

export type AuthMessageResponse = {
	message: string;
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

export type AdminRegisterProviderResponse = {
	userId?: string;
	message?: string;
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

