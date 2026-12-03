"use client";

import { useState, type ImgHTMLAttributes } from "react";
import { IMAGE_PLACEHOLDERS, resolveImageUrl } from "@/shared/utils/imageUrl";

type ResolvedImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & {
	src?: string | null;
	fallbackSrc?: string;
};

/** `<img>` that resolves backend-relative URLs and falls back to a placeholder on load errors. */
export function ResolvedImage({
	src,
	alt = "",
	fallbackSrc = IMAGE_PLACEHOLDERS.default,
	loading = "lazy",
	decoding = "async",
	onError,
	...rest
}: ResolvedImageProps) {
	const resolved = resolveImageUrl(src, fallbackSrc);
	const [failedSrc, setFailedSrc] = useState<string | null>(null);
	const useFallback = failedSrc === resolved;

	return (
		<img
			{...rest}
			loading={loading}
			decoding={decoding}
			src={useFallback ? fallbackSrc : resolved}
			alt={alt}
			onError={(event) => {
				setFailedSrc(resolved);
				onError?.(event);
			}}
		/>
	);
}
