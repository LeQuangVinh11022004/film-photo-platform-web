import { resolveImageUrl } from "@/shared/utils/imageUrl";

export { IMAGE_PLACEHOLDERS as DEMO_PLACEHOLDERS } from "@/shared/utils/imageUrl";

/** Backwards-compatible wrapper kept for existing feature imports. */
export function providerSpaceImageUrl(imageUrl?: string | null) {
	return resolveImageUrl(imageUrl);
}
