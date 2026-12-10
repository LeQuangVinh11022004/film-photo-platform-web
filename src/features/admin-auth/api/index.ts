import { endpoints } from "@/services/endpoints";
import { httpClient } from "@/services/httpClient";
import { clearAuthToken } from "@/services/authToken";
import type {
	AdminLoginRequest,
	AdminLoginResponse,
	AuthMessageResponse,
	ForgotPasswordRequest,
	ResetPasswordRequest,
} from "../types";

export async function loginUser(input: AdminLoginRequest) {
	const response = await httpClient.post<AdminLoginResponse>(endpoints.auth.login, input);
	return response.data;
}

export async function forgotPassword(input: ForgotPasswordRequest) {
	const response = await httpClient.post<AuthMessageResponse>(endpoints.auth.forgotPassword, input);
	return response.data;
}

export async function resetPassword(input: ResetPasswordRequest) {
	const response = await httpClient.post<AuthMessageResponse>(endpoints.auth.resetPassword, input);
	return response.data;
}


export const loginAdmin = loginUser;

export function logoutAdmin() {
	clearAuthToken();
}
