import { endpoints } from "@/services/endpoints";
import { httpClient } from "@/services/httpClient";
import {
	convertAvailabilityFromUtc,
	convertAvailabilityRequestToUtc,
	expandLocalDateRangeToUtcQuery,
} from "@/shared/utils/scheduleTimezone";
import type { PagedResponse } from "@/types";
import { providerSpaceImageUrl } from "../imageUrl";
import type {
	ListProviderSpacesParams,
	ProviderSpace,
	ProviderSpaceAvailability,
	ProviderSpaceAvailabilityRequest,
	ProviderSpaceImage,
	ProviderSpaceRequest,
} from "../types";

function normalizeSpace(space: ProviderSpace): ProviderSpace {
	return {
		...space,
		images: (space.images ?? []).map((image) => ({ ...image, imageUrl: providerSpaceImageUrl(image.imageUrl) })),
	};
}

export async function listMyProviderSpaces(params: ListProviderSpacesParams = {}) {
	const response = await httpClient.get<PagedResponse<ProviderSpace>>(endpoints.provider.spaces, { params });
	return { ...response.data, items: response.data.items.map(normalizeSpace) };
}

export async function getMyProviderSpace(spaceId: string) {
	const response = await httpClient.get<ProviderSpace>(`${endpoints.provider.spaces}/${encodeURIComponent(spaceId)}`);
	return normalizeSpace(response.data);
}

export async function createMyProviderSpace(input: ProviderSpaceRequest) {
	const response = await httpClient.post<ProviderSpace>(endpoints.provider.spaces, input);
	return normalizeSpace(response.data);
}

export async function updateMyProviderSpace(spaceId: string, input: ProviderSpaceRequest) {
	const response = await httpClient.put<ProviderSpace>(`${endpoints.provider.spaces}/${encodeURIComponent(spaceId)}`, input);
	return normalizeSpace(response.data);
}

export async function deleteMyProviderSpace(spaceId: string) {
	await httpClient.delete(`${endpoints.provider.spaces}/${encodeURIComponent(spaceId)}`);
}

export async function addMyProviderSpaceImage(spaceId: string, imageUrl: string, imageType?: string) {
	const response = await httpClient.post<ProviderSpaceImage>(
		`${endpoints.provider.spaces}/${encodeURIComponent(spaceId)}/images`,
		imageType ? { imageUrl, imageType } : { imageUrl },
	);
	return { ...response.data, imageUrl: providerSpaceImageUrl(response.data.imageUrl) };
}

export async function listMyProviderSpaceAvailability(spaceId: string, params: { fromDate?: string; toDate?: string } = {}) {
	const safeParams = expandLocalDateRangeToUtcQuery(params.fromDate, params.toDate);
	const response = await httpClient.get<ProviderSpaceAvailability[]>(
		`${endpoints.provider.spaces}/${encodeURIComponent(spaceId)}/availability`,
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

export async function createMyProviderSpaceAvailability(spaceId: string, input: ProviderSpaceAvailabilityRequest) {
	const payload = convertAvailabilityRequestToUtc(input);
	const response = await httpClient.post<ProviderSpaceAvailability>(
		`${endpoints.provider.spaces}/${encodeURIComponent(spaceId)}/availability`,
		payload,
	);
	return convertAvailabilityFromUtc(response.data);
}

export async function updateMyProviderSpaceAvailability(
	spaceId: string,
	availabilityId: string,
	input: ProviderSpaceAvailabilityRequest,
) {
	const payload = convertAvailabilityRequestToUtc(input);
	const response = await httpClient.put<ProviderSpaceAvailability>(
		`${endpoints.provider.spaces}/${encodeURIComponent(spaceId)}/availability/${encodeURIComponent(availabilityId)}`,
		payload,
	);
	return convertAvailabilityFromUtc(response.data);
}

export async function deleteMyProviderSpaceAvailability(spaceId: string, availabilityId: string) {
	await httpClient.delete(
		`${endpoints.provider.spaces}/${encodeURIComponent(spaceId)}/availability/${encodeURIComponent(availabilityId)}`,
	);
}

export async function deleteMyProviderSpaceImage(spaceId: string, imageId: string) {
	await httpClient.delete(`${endpoints.provider.spaces}/${encodeURIComponent(spaceId)}/images/${encodeURIComponent(imageId)}`);
}

export async function deleteMyProviderSpaceWithImages(spaceId: string) {
	const rawSpace = (
		await httpClient.get<ProviderSpace>(`${endpoints.provider.spaces}/${encodeURIComponent(spaceId)}`)
	).data;
	const images = rawSpace.images ?? [];
	const deletedImages: ProviderSpaceImage[] = [];

	const rollbackDeletedImages = async () => {
		if (deletedImages.length === 0) return;
		await Promise.allSettled(
			deletedImages.map((image) =>
				addMyProviderSpaceImage(
					spaceId,
					image.imageUrl,
					image.imageType ?? undefined,
				),
			),
		);
	};

	for (const image of images) {
		try {
			await deleteMyProviderSpaceImage(spaceId, image.imageId);
			deletedImages.push(image);
		} catch (imageError) {
			await rollbackDeletedImages();
			throw imageError;
		}
	}

	try {
		await deleteMyProviderSpace(spaceId);
	} catch (spaceError) {
		await rollbackDeletedImages();
		throw spaceError;
	}
}
