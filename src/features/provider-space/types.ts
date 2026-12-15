export type ProviderSpaceImage = {
	imageId: string;
	imageUrl: string;
	createdAt: string | null;
	imageType?: "COVER" | "INTERIOR" | "EQUIPMENT" | "AMENITY" | "OTHER" | string | null;
};

export type OperatingHours = {
	monday?: string | null;
	tuesday?: string | null;
	wednesday?: string | null;
	thursday?: string | null;
	friday?: string | null;
	saturday?: string | null;
	sunday?: string | null;
};

export type ProviderSpaceDetails = {
	lengthM: number | null;
	widthM: number | null;
	heightM: number | null;
	artisticStyle: string | null;
	supportedProcesses: string | null;
	hasNaturalLight?: boolean | null;
	hasBlackoutCurtains?: boolean | null;
	backdropTypes?: string | null;
	powerCapacityAmps?: number | null;
	hasThreePhasePower?: boolean | null;
	hasMakeupRoom?: boolean | null;
	supportedFilmFormats?: string | null;
	isTotalLightTight?: boolean | null;
	safelightTypes?: string | null;
	enlargerStationCount?: number | null;
	waterSupplyDetails?: string | null;
	hasTempControlledWater?: boolean | null;
	chemicalPolicy?: string | null;
	safetyEquipment?: string | null;
	lightingConditions: string | null;
	ventilationDetails: string | null;
	acousticDetails: string | null;
	usagePolicies: string | null;
	amenities: string[] | Record<string, unknown> | string | null;
	operatingHours: OperatingHours | Record<string, unknown> | string | null;
};

export type ProviderSpaceAvailabilityStatus = "AVAILABLE" | "BLOCKED" | "CLOSED";

export type ProviderSpaceAvailability = {
	availabilityId: string;
	spaceId: string;
	availableDate: string;
	startTime: string;
	endTime: string;
	status: ProviderSpaceAvailabilityStatus | string;
	price: number | null;
};

export type ProviderSpaceAvailabilityRequest = {
	availableDate: string;
	startTime: string;
	endTime: string;
	status: ProviderSpaceAvailabilityStatus;
	price: number | null;
};

export type ProviderSpaceConditionStatus =
	| "GOOD"
	| "NEEDS_REPAIR"
	| "DAMAGED"
	| "UNDER_MAINTENANCE";

export type ProviderSpace = {
	spaceId: string;
	providerId: string;
	name: string;
	type: string;
	description: string;
	address: string;
	city?: string | null;
	district?: string | null;
	latitude?: number | null;
	longitude?: number | null;
	floorNumber?: number | null;
	hasElevator?: boolean | null;
	capacity: number | null;
	hourlyRate?: number | null;
	minBookingHours?: number | null;
	securityDeposit?: number | null;
	cleaningFee?: number | null;
	status: string;
	conditionStatus?: ProviderSpaceConditionStatus | string;
	statusNote?: string | null;
	createdAt: string | null;
	updatedAt: string | null;
	details: ProviderSpaceDetails | null;
	images: ProviderSpaceImage[];
};

export type ProviderSpaceRequest = {
	name: string;
	type: string;
	description: string;
	address: string;
	city?: string | null;
	district?: string | null;
	latitude?: number | null;
	longitude?: number | null;
	floorNumber?: number | null;
	hasElevator?: boolean | null;
	capacity: number | null;
	hourlyRate?: number | null;
	minBookingHours?: number | null;
	securityDeposit?: number | null;
	cleaningFee?: number | null;
	status?: "ACTIVE" | "INACTIVE";
	conditionStatus?: ProviderSpaceConditionStatus;
	statusNote?: string | null;
	details?: ProviderSpaceDetails | null;
};

export type ListProviderSpacesParams = {
	type?: string;
	status?: string;
	page?: number;
	pageSize?: number;
};
