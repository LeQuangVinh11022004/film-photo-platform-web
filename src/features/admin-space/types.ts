import type {
	ProviderSpaceAvailability,
	ProviderSpaceDetails,
	ProviderSpaceImage,
} from "@/features/provider-space/types";

export type AdminSpace = {
	spaceId: string;
	providerId: string;
	providerBusinessName: string;
	name: string;
	type: string;
	description: string;
	address: string;
	city?: string | null;
	district?: string | null;
	latitude?: number | null;
	longitude?: number | null;
	floorNumber?: number | null;
	hasElevator?: boolean;
	capacity: number | null;
	hourlyRate: number;
	minBookingHours?: number;
	securityDeposit?: number;
	cleaningFee?: number;
	conditionStatus: string | null;
	statusNote: string | null;
	status: string;
	createdAt: string | null;
	updatedAt: string | null;
};

export type AdminSpaceDetail = AdminSpace & {
	providerApprovalStatus: string;
	details: ProviderSpaceDetails | null;
	images: ProviderSpaceImage[];
	availabilities: ProviderSpaceAvailability[];
};

export type AdminSpaceRequest = {
	providerId: string;
	name: string;
	type: string;
	description?: string | null;
	address: string;
	city?: string | null;
	district?: string | null;
	latitude?: number | null;
	longitude?: number | null;
	floorNumber?: number | null;
	hasElevator?: boolean | null;
	capacity: number;
	hourlyRate?: number | null;
	minBookingHours?: number | null;
	securityDeposit?: number | null;
	cleaningFee?: number | null;
	conditionStatus?: string | null;
	statusNote?: string | null;
	status: "ACTIVE" | "INACTIVE";
	details?: ProviderSpaceDetails | null;
};

export type ListAdminSpacesParams = {
	type?: string;
	status?: string;
	providerId?: string;
	page?: number;
	pageSize?: number;
};
