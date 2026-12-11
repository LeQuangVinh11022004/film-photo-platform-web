import { endpoints } from "@/services/endpoints";
import { httpClient } from "@/services/httpClient";
import type { PagedResponse } from "@/types";
import type {
	AdminProvider,
	AdminProviderApprovalStatus,
	AdminProviderUpdateRequest,
	ListAdminProvidersParams,
} from "../types";

export async function listAdminProviders(params: ListAdminProvidersParams = {}) {
	const response = await httpClient.get<PagedResponse<AdminProvider>>(endpoints.admin.providers, { params });
	return response.data;
}

export async function getAdminProviderById(providerId: string) {
	const response = await httpClient.get<AdminProvider>(`${endpoints.admin.providers}/${encodeURIComponent(providerId)}`);
	return response.data;
}

export async function updateAdminProvider(providerId: string, input: AdminProviderUpdateRequest) {
	const response = await httpClient.put<AdminProvider>(
		`${endpoints.admin.providers}/${encodeURIComponent(providerId)}`,
		input,
	);
	return response.data;
}

export async function deleteAdminProvider(providerId: string) {
	await httpClient.delete(`${endpoints.admin.providers}/${encodeURIComponent(providerId)}`);
}

export async function updateAdminProviderApproval(
	providerId: string,
	approvalStatus: AdminProviderApprovalStatus,
	rejectionReason?: string | null,
) {
	const response = await httpClient.patch<AdminProvider>(
		`${endpoints.admin.providers}/${encodeURIComponent(providerId)}/approval`,
		{
			approvalStatus,
			rejectionReason: approvalStatus === "REJECTED" ? (rejectionReason?.trim() || null) : null,
		},
	);
	return response.data;
}
