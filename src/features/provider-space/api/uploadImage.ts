import { endpoints } from "@/services/endpoints";
import { httpClient } from "@/services/httpClient";
import { prepareImageForUpload } from "@/shared/utils/imageUpload";
import { providerSpaceImageUrl } from "../imageUrl";
import type { ProviderSpaceImage } from "../types";

export async function uploadProviderSpaceImage(spaceId: string, file: File) {
	const prepared = await prepareImageForUpload(file);

	const body = new FormData();
	body.append("file", prepared, prepared.name);
	const response = await httpClient.post<ProviderSpaceImage>(
		`${endpoints.provider.spaces}/${encodeURIComponent(spaceId)}/images/upload`,
		body,
	);
	return { ...response.data, imageUrl: providerSpaceImageUrl(response.data.imageUrl) };
}
