/** Matches backend AdminProviderResponseDTO. */
export type AdminProvider = {
	providerId: string;
	businessName: string;
	description: string;
	address: string;
	phone: string;
	username?: string;
	email: string;
	accountStatus: string;
	approvalStatus: string;
	approvedByUserId?: string | null;
	approvedAt?: string | null;
	rejectionReason?: string | null;
	createdAt: string | null;
	updatedAt: string | null;
};

/** Approval status values accepted by the backend (PATCH .../approval). */
export type AdminProviderApprovalStatus = "APPROVED" | "REJECTED";

/** Matches backend AdminProviderUpdateRequestDTO. */
export type AdminProviderUpdateRequest = {
	businessName: string;
	description?: string | null;
	address: string;
	phone?: string | null;
};

export type ListAdminProvidersParams = {
	approvalStatus?: string;
	page?: number;
	pageSize?: number;
};
