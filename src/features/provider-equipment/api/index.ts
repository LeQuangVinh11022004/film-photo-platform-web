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
	ProviderEquipmentAvailability,
	ProviderEquipmentAvailabilityRequest,
	ProviderEquipmentCreateRequest,
	ProviderEquipmentUpdateRequest,
} from "../types";

function normalizeEquipment(item: ProviderEquipment): ProviderEquipment {
	return {
		...item,
		imageUrl: item.imageUrl ? providerSpaceImageUrl(item.imageUrl) : null,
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
) {
	const payload = convertAvailabilityRequestToUtc(input);
	const response = await httpClient.post<ProviderEquipmentAvailability>(
		`${endpoints.provider.equipment}/${encodeURIComponent(equipmentId)}/availability`,
		payload,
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
