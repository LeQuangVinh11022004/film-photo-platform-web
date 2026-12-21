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
	supplierOrReference?: string | null;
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
