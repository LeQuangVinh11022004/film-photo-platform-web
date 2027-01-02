import { endpoints } from "@/services/endpoints";
import { httpClient } from "@/services/httpClient";
import { providerSpaceImageUrl } from "@/features/provider-space/imageUrl";
import { prepareImageForUpload } from "@/shared/utils/imageUpload";
import {
	convertAvailabilityFromUtc,
	convertAvailabilityRequestToUtc,
	expandLocalDateRangeToUtcQuery,
} from "@/shared/utils/scheduleTimezone";
import type { PagedResponse } from "@/types";
import type {
	ListProviderEquipmentAvailabilityParams,
	ListProviderEquipmentParams,
	ProviderEquipment,
	ProviderEquipmentAssignment,
	ProviderEquipmentAssignmentRequest,
	ProviderEquipmentAvailability,
	ProviderEquipmentAvailabilityRequest,
	ProviderEquipmentCatalogRequest,
	ProviderEquipmentCreateRequest,
	ProviderEquipmentUnit,
	ProviderEquipmentUnitRequest,
	ProviderEquipmentUpdateRequest,
	RemoveProviderEquipmentFromSpaceParams,
} from "../types";

function normalizeEquipment(item: ProviderEquipment): ProviderEquipment {
	const images = Array.isArray(item.images)
		? item.images.map((img) => ({
				...img,
				imageUrl: providerSpaceImageUrl(img.imageUrl) ?? img.imageUrl,
			}))
		: [];
	const units = Array.isArray(item.units)
		? item.units.map((u) => ({
				...u,
				equipmentId: u.equipmentId ?? item.equipmentId,
			}))
		: [];
	const primaryUnit = units[0];
	const hasActiveUnit = units.some(
		(u) => (u.status ?? "").toUpperCase() === "ACTIVE",
	);
	const derivedStatus =
		units.length > 0
			? hasActiveUnit
				? "ACTIVE"
				: "INACTIVE"
			: (item.status ?? "INACTIVE");
	const goodActiveUnit = units.find(
		(u) =>
			(u.status ?? "").toUpperCase() === "ACTIVE" &&
			(u.conditionStatus ?? "").toUpperCase() === "GOOD",
	);
	const derivedCondition =
		goodActiveUnit?.conditionStatus ??
		primaryUnit?.conditionStatus ??
		item.conditionStatus ??
		"GOOD";
	const primaryImage = item.imageUrl
		? providerSpaceImageUrl(item.imageUrl)
		: (images[0]?.imageUrl ?? null);
	return {
		...item,
		unitId: item.unitId ?? primaryUnit?.unitId,
		serialNumber: item.serialNumber ?? primaryUnit?.serialNumber ?? null,
		status: derivedStatus,
		conditionStatus: derivedCondition,
		statusNote: item.statusNote ?? primaryUnit?.statusNote ?? null,
		imageUrl: primaryImage,
		images,
		units,
	};
}

export async function listMyProviderEquipment(params: ListProviderEquipmentParams = {}) {
	const response = await httpClient.get<PagedResponse<ProviderEquipment>>(endpoints.provider.equipment, { params });
	return { ...response.data, items: response.data.items.map(normalizeEquipment) };
}

export async function getMyProviderEquipment(equipmentId: string) {
	const response = await httpClient.get<ProviderEquipment>(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}`,
	);
	return normalizeEquipment(response.data);
}

export async function createMyProviderEquipment(input: ProviderEquipmentCreateRequest) {
	const response = await httpClient.post<ProviderEquipment>(endpoints.provider.equipment, input);
	return normalizeEquipment(response.data);
}

export async function updateMyProviderEquipment(equipmentId: string, input: ProviderEquipmentUpdateRequest) {
	const response = await httpClient.put<ProviderEquipment>(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}`,
		input,
	);
	return normalizeEquipment(response.data);
}

export async function updateMyProviderEquipmentCatalog(
	equipmentId: string,
	input: ProviderEquipmentCatalogRequest,
) {
	const response = await httpClient.put<ProviderEquipment>(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/catalog`,
		input,
	);
	return normalizeEquipment(response.data);
}

export async function listMyProviderEquipmentUnits(equipmentId: string) {
	const response = await httpClient.get<ProviderEquipmentUnit[]>(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/units`,
	);
	return response.data;
}

export async function getMyProviderEquipmentUnit(
	equipmentId: string,
	unitId: string,
) {
	const response = await httpClient.get<ProviderEquipmentUnit>(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/units/${encodeURIComponent(unitId)}`,
	);
	return response.data;
}

export async function addMyProviderEquipmentUnit(
	equipmentId: string,
	input: ProviderEquipmentUnitRequest,
) {
	const response = await httpClient.post<ProviderEquipmentUnit>(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/units`,
		input,
	);
	return response.data;
}

export async function updateMyProviderEquipmentUnit(
	equipmentId: string,
	unitId: string,
	input: ProviderEquipmentUnitRequest,
) {
	const response = await httpClient.put<ProviderEquipmentUnit>(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/units/${encodeURIComponent(unitId)}`,
		input,
	);
	return response.data;
}

export async function deleteMyProviderEquipmentUnit(
	equipmentId: string,
	unitId: string,
) {
	await httpClient.delete(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/units/${encodeURIComponent(unitId)}`,
	);
}

export async function deleteMyProviderEquipment(equipmentId: string) {
	await httpClient.delete(`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}`);
}

export async function uploadMyProviderEquipmentImage(equipmentId: string, file: File) {
	const prepared = await prepareImageForUpload(file);
	const body = new FormData();
	body.append("file", prepared, prepared.name);
	const response = await httpClient.post<ProviderEquipment>(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/image`,
		body,
	);
	return normalizeEquipment(response.data);
}

export async function deleteMyProviderEquipmentImage(equipmentId: string) {
	await httpClient.delete(`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/image`);
}

export async function addMyProviderEquipmentImage(equipmentId: string, file: File) {
	const prepared = await prepareImageForUpload(file);
	const body = new FormData();
	body.append("file", prepared, prepared.name);
	const response = await httpClient.post<ProviderEquipment>(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/images`,
		body,
	);
	return normalizeEquipment(response.data);
}

export async function deleteMyProviderEquipmentImageById(equipmentId: string, imageId: string) {
	const response = await httpClient.delete<ProviderEquipment>(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/images/${encodeURIComponent(imageId)}`,
	);
	return normalizeEquipment(response.data);
}

export async function listMyProviderEquipmentAssignments(equipmentId: string) {
	const response = await httpClient.get<ProviderEquipmentAssignment[]>(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/space-assignments`,
	);
	return response.data;
}

export async function listMyProviderSpaceEquipmentAssignments(spaceId: string) {
	const response = await httpClient.get<ProviderEquipmentAssignment[]>(
		`${endpoints.provider.spaces}/${encodeURIComponent(spaceId)}/equipment-assignments`,
	);
	return response.data;
}

export async function assignMyProviderEquipmentToSpace(
	equipmentId: string,
	spaceId: string,
	input: ProviderEquipmentAssignmentRequest,
) {
	await httpClient.put(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/spaces/${encodeURIComponent(spaceId)}`,
		input,
	);
}

export async function removeMyProviderEquipmentFromSpace(
	equipmentId: string,
	spaceId: string,
	options?: RemoveProviderEquipmentFromSpaceParams,
) {
	const params: Record<string, unknown> = {};
	if (options?.unitIds && options.unitIds.length > 0) {
		params.unitIds = options.unitIds;
	} else if (options?.quantity !== undefined) {
		params.quantity = options.quantity;
	}
	await httpClient.delete(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/spaces/${encodeURIComponent(spaceId)}`,
		Object.keys(params).length > 0
			? { params, paramsSerializer: { indexes: null } }
			: undefined,
	);
}

export async function deleteAllMyProviderEquipmentImages(equipmentId: string) {
	const detail = await getMyProviderEquipment(equipmentId);
	const images = detail.images ?? [];
	if (images.length > 0) {
		for (const img of images) {
			await deleteMyProviderEquipmentImageById(equipmentId, img.imageId);
		}
	} else if (detail.imageUrl) {
		await deleteMyProviderEquipmentImage(equipmentId);
	}
}

export async function deleteMyProviderEquipmentWithImages(equipmentId: string) {
	const assignments = await listMyProviderEquipmentAssignments(equipmentId).catch(() => []);
	const assignedSpaceIds = Array.from(new Set(assignments.map((a) => a.spaceId)));
	for (const spaceId of assignedSpaceIds) {
		await removeMyProviderEquipmentFromSpace(equipmentId, spaceId);
	}
	await deleteAllMyProviderEquipmentImages(equipmentId);
	await deleteMyProviderEquipment(equipmentId);
}

export async function listMyProviderEquipmentAvailability(
	equipmentId: string,
	params: ListProviderEquipmentAvailabilityParams = {},
) {
	const safeParams = expandLocalDateRangeToUtcQuery(params.fromDate, params.toDate);
	const response = await httpClient.get<ProviderEquipmentAvailability[]>(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/availability`,
		{ params: safeParams },
	);
	const converted = response.data.map(convertAvailabilityFromUtc);
	if (params.fromDate && params.toDate && params.fromDate <= params.toDate) {
		return converted.filter(
			(item) => item.availableDate >= params.fromDate! && item.availableDate <= params.toDate!,
		);
	}
	return converted;
}

export async function createMyProviderEquipmentAvailability(
	equipmentId: string,
	input: ProviderEquipmentAvailabilityRequest,
	unitId?: string,
) {
	const payload = convertAvailabilityRequestToUtc(input);
	const response = await httpClient.post<ProviderEquipmentAvailability>(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/availability`,
		payload,
		unitId ? { params: { unitId } } : undefined,
	);
	return convertAvailabilityFromUtc(response.data);
}

export async function updateMyProviderEquipmentAvailability(
	equipmentId: string,
	availabilityId: string,
	input: ProviderEquipmentAvailabilityRequest,
) {
	const payload = convertAvailabilityRequestToUtc(input);
	const response = await httpClient.put<ProviderEquipmentAvailability>(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/availability/${encodeURIComponent(availabilityId)}`,
		payload,
	);
	return convertAvailabilityFromUtc(response.data);
}

export async function deleteMyProviderEquipmentAvailability(
	equipmentId: string,
	availabilityId: string,
) {
	await httpClient.delete(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/availability/${encodeURIComponent(availabilityId)}`,
	);
}
