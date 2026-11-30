import { endpoints } from "@/services/endpoints";
import { httpClient } from "@/services/httpClient";
import { providerSpaceImageUrl } from "@/features/provider-space/imageUrl";
import type { AccountProfile } from "../types";

const maxImageSize = 10 * 1024 * 1024;
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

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
	if (!allowedImageTypes.has(file.type)) {
		throw new Error("Choose a JPG, PNG, or WebP image.");
	}
	if (file.size > maxImageSize) {
		throw new Error("Image size must be 10 MB or less.");
	}
	const body = new FormData();
	body.append("file", file, file.name);
	const response = await httpClient.post<AccountProfile>(endpoints.account.avatar, body);
	return normalizeProfile(response.data);
}

export async function deleteMyAccountAvatar() {
	await httpClient.delete(endpoints.account.avatar);
}
