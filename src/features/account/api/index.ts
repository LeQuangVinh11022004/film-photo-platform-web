import { endpoints } from "@/services/endpoints";
import { httpClient } from "@/services/httpClient";
import { providerSpaceImageUrl } from "@/features/provider-space/imageUrl";
import { prepareImageForUpload } from "@/shared/utils/imageUpload";
import type { AccountProfile } from "../types";

function normalizeProfile(profile: AccountProfile): AccountProfile {
	return {
		...profile,
		avatarUrl: profile.avatarUrl ? providerSpaceImageUrl(profile.avatarUrl) : "",
	};
}

export async function getMyAccountProfile() {
	const response = await httpClient.get<AccountProfile>(endpoints.account.me);
	return normalizeProfile(response.data);
}

export async function uploadMyAccountAvatar(file: File) {
	const prepared = await prepareImageForUpload(file);
	const body = new FormData();
	body.append("file", prepared, prepared.name);
	const response = await httpClient.post<AccountProfile>(endpoints.account.avatar, body);
	return normalizeProfile(response.data);
}

export async function deleteMyAccountAvatar() {
	await httpClient.delete(endpoints.account.avatar);
}
