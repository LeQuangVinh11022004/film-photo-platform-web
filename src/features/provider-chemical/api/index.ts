import { endpoints } from "@/services/endpoints";
import { httpClient } from "@/services/httpClient";
import { providerSpaceImageUrl } from "@/features/provider-space/imageUrl";
import { prepareImageForUpload } from "@/shared/utils/imageUpload";
import type { PagedResponse } from "@/types";
import type {
	ListProviderChemicalsParams,
	ProviderChemical,
	ProviderChemicalAssignment,
	ProviderChemicalAssignmentRequest,
	ProviderChemicalBatch,
	ProviderChemicalBatchCreateRequest,
	ProviderChemicalBatchMovementRequest,
	ProviderChemicalBatchUpdateRequest,
	ProviderChemicalCreateRequest,
	ProviderChemicalRequest,
	ProviderChemicalStockAdjustmentRequest,
} from "../types";

function normalizeChemical(item: ProviderChemical): ProviderChemical {
	return {
		...item,
		imageUrl: item.imageUrl ? providerSpaceImageUrl(item.imageUrl) : null,
	};
}

export async function listMyProviderChemicals(params: ListProviderChemicalsParams = {}) {
	const response = await httpClient.get<PagedResponse<ProviderChemical>>(endpoints.provider.chemicals, { params });
	return { ...response.data, items: response.data.items.map(normalizeChemical) };
}

export async function getMyProviderChemical(chemicalId: string) {
	const response = await httpClient.get<ProviderChemical>(
		`${endpoints.provider.chemicals}/${encodeURIComponent(chemicalId)}`,
	);
	return normalizeChemical(response.data);
}

export async function createMyProviderChemical(input: ProviderChemicalCreateRequest) {
	const response = await httpClient.post<ProviderChemical>(endpoints.provider.chemicals, input);
	return normalizeChemical(response.data);
}

export async function updateMyProviderChemical(chemicalId: string, input: ProviderChemicalRequest) {
	const response = await httpClient.put<ProviderChemical>(
		`${endpoints.provider.chemicals}/${encodeURIComponent(chemicalId)}`,
		input,
	);
	return normalizeChemical(response.data);
}

export async function adjustMyProviderChemicalStock(
	chemicalId: string,
	input: ProviderChemicalStockAdjustmentRequest,
) {
	const response = await httpClient.post<ProviderChemical>(
		`${endpoints.provider.chemicals}/${encodeURIComponent(chemicalId)}/stock-adjustments`,
		input,
	);
	return normalizeChemical(response.data);
}

export async function listMyProviderChemicalBatches(chemicalId: string) {
	const response = await httpClient.get<ProviderChemicalBatch[]>(
		`${endpoints.provider.chemicals}/${encodeURIComponent(chemicalId)}/batches`,
	);
	return response.data;
}

export async function getMyProviderChemicalBatch(
	chemicalId: string,
	batchId: string,
) {
	const response = await httpClient.get<ProviderChemicalBatch>(
		`${endpoints.provider.chemicals}/${encodeURIComponent(chemicalId)}/batches/${encodeURIComponent(batchId)}`,
	);
	return response.data;
}

export async function createMyProviderChemicalBatch(
	chemicalId: string,
	input: ProviderChemicalBatchCreateRequest,
) {
	const response = await httpClient.post<ProviderChemicalBatch>(
		`${endpoints.provider.chemicals}/${encodeURIComponent(chemicalId)}/batches`,
		input,
	);
	return response.data;
}

export async function updateMyProviderChemicalBatch(
	chemicalId: string,
	batchId: string,
	input: ProviderChemicalBatchUpdateRequest,
) {
	const response = await httpClient.put<ProviderChemicalBatch>(
		`${endpoints.provider.chemicals}/${encodeURIComponent(chemicalId)}/batches/${encodeURIComponent(batchId)}`,
		input,
	);
	return response.data;
}

export async function applyMyProviderChemicalBatchMovement(
	chemicalId: string,
	batchId: string,
	input: ProviderChemicalBatchMovementRequest,
) {
	const response = await httpClient.post<ProviderChemicalBatch>(
		`${endpoints.provider.chemicals}/${encodeURIComponent(chemicalId)}/batches/${encodeURIComponent(batchId)}/movements`,
		input,
	);
	return response.data;
}

export async function uploadMyProviderChemicalImage(chemicalId: string, file: File) {
	const prepared = await prepareImageForUpload(file);
	const body = new FormData();
	body.append("file", prepared, prepared.name);
	const response = await httpClient.post<ProviderChemical>(
		`${endpoints.provider.chemicals}/${encodeURIComponent(chemicalId)}/image`,
		body,
	);
	return normalizeChemical(response.data);
}

export async function deleteMyProviderChemicalImage(chemicalId: string) {
	await httpClient.delete(`${endpoints.provider.chemicals}/${encodeURIComponent(chemicalId)}/image`);
}

export async function deleteMyProviderChemical(chemicalId: string) {
	await httpClient.delete(`${endpoints.provider.chemicals}/${encodeURIComponent(chemicalId)}`);
}

export async function listMyProviderChemicalAssignments(chemicalId: string) {
	const response = await httpClient.get<ProviderChemicalAssignment[]>(
		`${endpoints.provider.chemicals}/${encodeURIComponent(chemicalId)}/darkroom-assignments`,
	);
	return response.data;
}

export async function listMyProviderDarkroomChemicalAssignments(darkroomId: string) {
	const response = await httpClient.get<ProviderChemicalAssignment[]>(
		`${endpoints.provider.darkrooms}/${encodeURIComponent(darkroomId)}/chemical-assignments`,
	);
	return response.data;
}

export async function assignMyProviderChemicalToDarkroom(
	chemicalId: string,
	darkroomId: string,
	input: ProviderChemicalAssignmentRequest,
) {
	await httpClient.put(
		`${endpoints.provider.chemicals}/${encodeURIComponent(chemicalId)}/darkrooms/${encodeURIComponent(darkroomId)}`,
		input,
	);
}

export async function removeMyProviderChemicalFromDarkroom(
	chemicalId: string,
	darkroomId: string,
) {
	await httpClient.delete(
		`${endpoints.provider.chemicals}/${encodeURIComponent(chemicalId)}/darkrooms/${encodeURIComponent(darkroomId)}`,
	);
}

export async function deleteMyProviderChemicalWithImage(chemicalId: string) {
	const assignments = await listMyProviderChemicalAssignments(chemicalId).catch(() => []);
	for (const assignment of assignments) {
		await removeMyProviderChemicalFromDarkroom(chemicalId, assignment.darkroomId);
	}
	const detail = await getMyProviderChemical(chemicalId);
	if (detail.imageUrl) {
		await deleteMyProviderChemicalImage(chemicalId);
	}
	await deleteMyProviderChemical(chemicalId);
}
