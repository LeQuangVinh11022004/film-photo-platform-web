export type ProviderChemicalStatus = "ACTIVE" | "INACTIVE";

export type ProviderChemicalMovementType =
	| "PURCHASE"
	| "CONSUMPTION"
	| "ADJUSTMENT"
	| "WASTE";

export type ProviderChemical = {
	chemicalId: string;
	darkroomId?: string | null;
	name: string;
	chemicalType: string;
	brand: string | null;
	stockQuantity: number;
	usableStockQuantity?: number;
	stockUnit: string;
	minimumStock: number;
	isLowStock: boolean;
	unitCost: number | null;
	unitSellingPrice: number | null;
	expiresOn: string | null;
	status: ProviderChemicalStatus | string;
	statusNote: string | null;
	imageUrl?: string | null;
	createdAt: string;
	updatedAt: string | null;
};

export type ProviderChemicalRequest = {
	name: string;
	chemicalType: string;
	brand?: string | null;
	stockQuantity: number;
	stockUnit: string;
	minimumStock: number;
	unitCost?: number | null;
	unitSellingPrice: number;
	expiresOn?: string | null;
	status: ProviderChemicalStatus;
	statusNote?: string | null;
};

export type ProviderChemicalCreateRequest = ProviderChemicalRequest;

export type ProviderChemicalStockAdjustmentRequest = {
	movementType: ProviderChemicalMovementType;
	quantityDelta: number;
	unitCost?: number | null;
	expiresOn?: string | null;
	batchNumber?: string | null;
	openedAt?: string | null;
	openedShelfLifeDays?: number | null;
	supplierOrReference?: string | null;
	note?: string | null;
};

export type ProviderChemicalBatchStatus = "ACTIVE" | "INACTIVE" | "EXPIRED";

export type ProviderChemicalBatch = {
	batchId: string;
	batchNumber: string;
	initialQuantity: number;
	remainingQuantity: number;
	unitCost: number;
	expiresOn: string;
	effectiveExpiresOn: string;
	isExpired: boolean;
	openedAt: string | null;
	openedShelfLifeDays: number | null;
	status: ProviderChemicalBatchStatus | string;
	statusNote: string | null;
	createdAt: string;
};

export type ProviderChemicalBatchCreateRequest = {
	batchNumber?: string | null;
	quantity: number;
	unitCost: number;
	expiresOn: string;
	openedAt?: string | null;
	openedShelfLifeDays?: number | null;
	supplierOrReference?: string | null;
	note?: string | null;
};

export type ProviderChemicalBatchUpdateRequest = {
	expiresOn: string;
	openedAt?: string | null;
	openedShelfLifeDays?: number | null;
	status: ProviderChemicalBatchStatus;
	statusNote?: string | null;
};

export type ProviderChemicalBatchMovementType = "CONSUMPTION" | "WASTE";

export type ProviderChemicalBatchMovementRequest = {
	movementType: ProviderChemicalBatchMovementType;
	quantity: number;
	note?: string | null;
};

export type ListProviderChemicalsParams = {
	darkroomId?: string;
	status?: string;
	page?: number;
	pageSize?: number;
};

export type ProviderChemicalAssignmentRequest = {
	isIncludedInSpaceRate: boolean;
};

export type ProviderChemicalAssignment = {
	chemicalId: string;
	chemicalName: string;
	darkroomId: string;
	darkroomName: string;
	isIncludedInSpaceRate: boolean;
};
