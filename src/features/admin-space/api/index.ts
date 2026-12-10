import { endpoints } from "@/services/endpoints";
import { httpClient } from "@/services/httpClient";
import type { PagedResponse } from "@/types";
import type { AdminSpace, AdminSpaceDetail, ListAdminSpacesParams } from "../types";

// Admins may only review spaces and change their status; creating, editing and
// deleting spaces is a provider-only responsibility.
export async function listAdminSpaces(params: ListAdminSpacesParams = {}) {
	const response = await httpClient.get<PagedResponse<AdminSpace>>(endpoints.admin.spaces, { params });
	return response.data;
}

export async function getAdminSpaceById(spaceId: string, fresh = false) {
	const response = await httpClient.get<AdminSpaceDetail>(`${endpoints.admin.spaces}/${encodeURIComponent(spaceId)}`, fresh ? { headers: { "X-Bypass-Cache": "true" } } : undefined);
	return response.data;
}

export async function updateAdminSpaceStatus(spaceId: string, status: "ACTIVE" | "INACTIVE") {
	const response = await httpClient.patch<AdminSpace>(
		`${endpoints.admin.spaces}/${encodeURIComponent(spaceId)}/status`,
		{ status },
	);
	return response.data;
}
