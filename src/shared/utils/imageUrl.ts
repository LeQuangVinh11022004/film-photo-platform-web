export const IMAGE_PLACEHOLDERS = {
	darkroom:
		"https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=900&q=80",
	studio:
		"https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=900&q=80",
	default:
		"https://images.unsplash.com/photo-1516321497487-e288fb19713f?auto=format&fit=crop&w=900&q=80",
} as const;

/** Origin of the backend, without the trailing `/api` path. Empty when requests go through the Next.js proxy. */
function apiOrigin(): string {
	const raw = process.env.NEXT_PUBLIC_API_URL?.trim();
	if (!raw || raw.startsWith("/")) return "";
	try {
		const parsed = new URL(raw);
		return `${parsed.protocol}//${parsed.host}`;
	} catch {
		return "";
	}
}

function placeholderFor(raw: string): string {
	const lower = raw.toLowerCase();
	if (lower.includes("darkroom") || lower.includes("print")) {
		return IMAGE_PLACEHOLDERS.darkroom;
	}
	if (lower.includes("studio")) return IMAGE_PLACEHOLDERS.studio;
	return IMAGE_PLACEHOLDERS.default;
}

function looksLikeLocalPath(path: string): boolean {
	return /^\/(?:[a-z]:[\\/]|data\/|storage\/|sdcard\/|mnt\/|var\/|private\/|users\/|tmp\/)/i.test(path);
}

function localFileName(path: string): string {
	const name = path.split("/").pop();
	if (!name) return "";
	try {
		return decodeURIComponent(name);
	} catch {
		return name;
	}
}

/**
 * Normalizes an image URL returned by the backend so the browser can actually load it.
 *
 * - Seed/demo URLs (`images.example.com`) become real film-photo placeholders.
 * - Relative paths (`/uploads/...`) are resolved against the API origin when the app
 *   calls the backend directly, so they do not depend on a Next.js rewrite.
 * - Stale absolute localhost URLs are re-pointed at the configured API host.
 * - Data/blob URLs are passed through unchanged (modal previews rely on this).
 */
export function resolveImageUrl(
	value?: string | null,
	fallback: string = IMAGE_PLACEHOLDERS.default,
): string {
	if (typeof value !== "string") return fallback;
	const trimmed = value.trim();
	if (!trimmed) return fallback;
	if (/^(data:image\/|blob:)/i.test(trimmed)) return trimmed;

	if (/example\.(com|test)/i.test(trimmed)) return placeholderFor(trimmed);

	const origin = apiOrigin();

	if (/^https?:\/\//i.test(trimmed)) {
		try {
			const parsed = new URL(trimmed);
			if (looksLikeLocalPath(parsed.pathname)) {
				const name = localFileName(parsed.pathname);
				return origin && name
					? `${origin}/uploads/${encodeURIComponent(name)}`
					: fallback;
			}
			if (
				origin &&
				/^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/i.test(parsed.hostname)
			) {
				return `${origin}${parsed.pathname}${parsed.search}${parsed.hash}`;
			}
			if (
				origin &&
				parsed.protocol === "http:" &&
				parsed.host === new URL(origin).host
			) {
				parsed.protocol = "https:";
			}
			return parsed.toString();
		} catch {
			return fallback;
		}
	}

	if (/^file:\/\//i.test(trimmed)) return fallback;

	const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
	if (looksLikeLocalPath(path)) {
		const name = localFileName(path);
		return origin && name ? `${origin}/uploads/${encodeURIComponent(name)}` : fallback;
	}
	return origin ? `${origin}${path}` : path;
}
