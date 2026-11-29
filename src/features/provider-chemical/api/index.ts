import { endpoints } from "@/services/endpoints";
import { httpClient } from "@/services/httpClient";
import { providerSpaceImageUrl } from "@/features/provider-space/imageUrl";
import type { PagedResponse } from "@/types";
import type {
	ListProviderChemicalsParams,
	ProviderChemical,
	ProviderChemicalCreateRequest,
	ProviderChemicalRequest,
	ProviderChemicalStockAdjustmentRequest,
} from "../types";

const maxImageSize = 10 * 1024 * 1024;
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export function validateChemicalImageFile(file: File): string | null {
	if (!allowedImageTypes.has(file.type)) {
		return "Choose a JPG, PNG, or WebP image.";
	}
	if (file.size > maxImageSize) {
		return "Image size must be 10 MB or less.";
	}
	return null;
}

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

export async function uploadMyProviderChemicalImage(chemicalId: string, file: File) {
	const validationError = validateChemicalImageFile(file);
	if (validationError) {
		throw new Error(validationError);
	}
	const body = new FormData();
	body.append("file", file, file.name);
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
