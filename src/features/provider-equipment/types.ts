export type ProviderEquipmentConditionStatus =
	| "GOOD"
	| "NEEDS_REPAIR"
	| "DAMAGED"
	| "UNDER_MAINTENANCE";

export type ProviderEquipmentStatus = "ACTIVE" | "INACTIVE";

export type ProviderEquipmentUnit = {
	unitId: string;
	equipmentId?: string;
	serialNumber: string | null;
	status: ProviderEquipmentStatus | string;
	conditionStatus: ProviderEquipmentConditionStatus | string;
	statusNote: string | null;
};

export type ProviderEquipmentImage = {
	imageId: string;
	imageUrl: string;
	displayOrder: number;
	createdAt: string;
};

export type ProviderEquipment = {
	equipmentId: string;
	unitId?: string;
	units?: ProviderEquipmentUnit[];
	spaceId?: string;
	spaceType?: "STUDIO" | "DARKROOM" | string;
	equipmentType: string;
	name: string;
	category: string;
	serialNumber?: string | null;
	variant: string | null;
	description: string | null;
	specificationsJson: string | null;
	rentalPrice: number | null;
	status?: ProviderEquipmentStatus | string;
	conditionStatus?: ProviderEquipmentConditionStatus | string;
	statusNote?: string | null;
	imageUrl?: string | null;
	images?: ProviderEquipmentImage[];
	createdAt: string;
	updatedAt: string | null;
};

export type ProviderEquipmentCreateRequest = {
	equipmentType: string;
	name: string;
	category: string;
	serialNumber: string;
	variant?: string | null;
	description?: string | null;
	specificationsJson?: string | null;
	rentalPrice?: number | null;
};

export type ProviderEquipmentUpdateRequest = {
	equipmentType: string;
	name: string;
	category: string;
	serialNumber: string;
	variant?: string | null;
	description?: string | null;
	specificationsJson?: string | null;
	rentalPrice?: number | null;
	status: ProviderEquipmentStatus;
	conditionStatus: ProviderEquipmentConditionStatus;
	statusNote?: string | null;
};

export type ProviderEquipmentCatalogRequest = {
	equipmentType: string;
	name: string;
	category: string;
	variant?: string | null;
	description?: string | null;
	specificationsJson?: string | null;
	rentalPrice?: number | null;
};

export type ProviderEquipmentUnitRequest = {
	serialNumber: string;
	status: ProviderEquipmentStatus;
	conditionStatus: ProviderEquipmentConditionStatus;
	statusNote?: string | null;
};

export type ListProviderEquipmentParams = {
	status?: string;
	category?: string;
	page?: number;
	pageSize?: number;
};

export type Equipment = ProviderEquipment;

export type ProviderEquipmentAvailabilityStatus = "AVAILABLE" | "BLOCKED" | "CLOSED" | string;

export type ProviderEquipmentAvailability = {
	availabilityId: string;
	equipmentId: string;
	unitId?: string;
	availableDate: string;
	startTime: string;
	endTime: string;
	status: ProviderEquipmentAvailabilityStatus;
	price: number | null;
};

export type ProviderEquipmentAvailabilityRequest = {
	availableDate: string;
	startTime: string;
	endTime: string;
	status: string;
	price: number | null;
};

export type ListProviderEquipmentAvailabilityParams = {
	fromDate?: string;
	toDate?: string;
};

export type ProviderEquipmentAssignmentRequest = {
	isIncludedInSpaceRate: boolean;
	overrideRentalPrice?: number | null;
};

export type ProviderEquipmentSpaceAssignmentRequest = {
	quantity: number;
	isIncludedInSpaceRate: boolean;
	overrideRentalPrice?: number | null;
};

export type RemoveProviderEquipmentFromSpaceParams = {
	quantity?: number;
	unitIds?: string[];
};

export type ProviderEquipmentAssignment = {
	equipmentId: string;
	unitId: string;
	equipmentName: string;
	serialNumber: string;
	spaceId: string;
	spaceName: string;
	spaceType: "STUDIO" | "DARKROOM" | string;
	isIncludedInSpaceRate: boolean;
	overrideRentalPrice: number | null;
};
