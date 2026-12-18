import type { Status } from "@/types";
export type Reservation = { id: string; photographerName: string; startTime: string; endTime: string; totalAmount: number; status: Status; createdAt: string; };

export type ProviderBookingStatus = "AWAITING_DEPOSIT" | "CONFIRMED" | "IN_PROGRESS" | "CANCELLED" | "COMPLETED" | "NO_SHOW" | string;

export type ProviderBookingEquipment = {
	equipmentId: string;
	equipmentUnitId?: string | null;
	serialNumber?: string | null;
	name: string;
	imageUrl?: string | null;
	quantity: number;
	unitPrice: number;
};

export type ProviderBookingChemical = {
	chemicalId: string;
	name: string;
	imageUrl?: string | null;
	quantity: number;
	stockUnit: string;
	unitPrice: number;
	lineTotal: number;
};

export type ProviderBookingSegment = {
	scheduleId: string;
	availabilityId: string;
	resourceType: string;
	resourceId: string;
	resourceName: string;
	startAt: string;
	endAt: string;
	status: string;
	checkInAt: string | null;
	checkOutAt: string | null;
	actualStartAt: string | null;
	actualEndAt: string | null;
	actualDurationMinutes: number | null;
	equipment: ProviderBookingEquipment[];
};

export type ProviderBooking = {
	bookingId: string;
	photographerId: string;
	providerId: string;
	spaceId: string;
	packageId: string | null;
	bookingDate: string;
	startTime: string;
	endTime: string;
	totalAmount: number;
	depositAmount?: number;
	depositDueAt?: string | null;
	depositStatus?: string;
	status: ProviderBookingStatus;
	sessionStatus: string;
	checkInAt?: string | null;
	checkOutAt?: string | null;
	actualStartAt?: string | null;
	actualEndAt?: string | null;
	actualDurationMinutes?: number | null;
	photographerName: string;
	providerName: string;
	spaceName: string;
	equipmentName?: string | null;
	packageName: string | null;
	createdAt: string;
	segments?: ProviderBookingSegment[];
	equipment: ProviderBookingEquipment[];
	chemicals?: ProviderBookingChemical[];
};

/** Matches backend ProviderBookingAllocationResponseDTO. */
export type ProviderBookingAllocation = {
	scheduleId: string;
	availabilityId: string | null;
	resourceType: string;
	resourceId: string;
	resourceName: string;
	startAt: string;
	endAt: string;
	quantity: number;
	status: string;
	canCheckInOut: boolean;
	canCheckIn: boolean;
	canCheckOut: boolean;
	checkInAt: string | null;
	checkOutAt: string | null;
	actualStartAt?: string | null;
	actualEndAt?: string | null;
	actualDurationMinutes?: number | null;
	checkedInByUserId?: string | null;
	checkedOutByUserId?: string | null;
	staffNote?: string | null;
};

export type ProviderBookingCancellation = {
	bookingId: string;
	status: string;
	refundAmount: number;
	refundTransactionId: string | null;
	refundStatus: string;
	packageUseRestored: boolean;
	policy: string;
};
