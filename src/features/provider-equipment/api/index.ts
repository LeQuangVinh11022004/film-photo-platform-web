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
	ProviderEquipmentSpaceAssignmentRequest,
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
	const primaryImage = item.imageUrl
		? providerSpaceImageUrl(item.imageUrl)
		: (images[0]?.imageUrl ?? null);
	return {
		...item,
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

export async function assignMyProviderEquipmentUnitToSpace(
	equipmentId: string,
	unitId: string,
	spaceId: string,
	input: ProviderEquipmentAssignmentRequest,
) {
	await httpClient.put(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/units/${encodeURIComponent(unitId)}/spaces/${encodeURIComponent(spaceId)}`,
		input,
	);
}

export async function removeMyProviderEquipmentUnitFromSpace(
	equipmentId: string,
	unitId: string,
	spaceId: string,
) {
	await httpClient.delete(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/units/${encodeURIComponent(unitId)}/spaces/${encodeURIComponent(spaceId)}`,
	);
}

export async function assignMyProviderEquipmentToSpace(
	equipmentId: string,
	spaceId: string,
	input: ProviderEquipmentSpaceAssignmentRequest,
) {
	await httpClient.put(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/spaces/${encodeURIComponent(spaceId)}`,
		input,
	);
}

export async function removeMyProviderEquipmentFromSpace(
	equipmentId: string,
	spaceId: string,
	params?: RemoveProviderEquipmentFromSpaceParams,
) {
	const search = new URLSearchParams();
	if (params?.quantity != null) {
		search.set("quantity", String(params.quantity));
	}
	if (params?.unitIds && params.unitIds.length > 0) {
		for (const unitId of params.unitIds) {
			search.append("unitIds", unitId);
		}
	}
	const queryString = search.toString();
	await httpClient.delete(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/spaces/${encodeURIComponent(spaceId)}${queryString ? `?${queryString}` : ""}`,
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
	for (const assignment of assignments) {
		await removeMyProviderEquipmentUnitFromSpace(
			equipmentId,
			assignment.unitId,
			assignment.spaceId,
		);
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
