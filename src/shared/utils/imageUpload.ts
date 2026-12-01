export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
	"image/jpeg",
	"image/png",
	"image/webp",
]);

const IMAGE_EXTENSION_PATTERN = /\.(jpe?g|png|webp|gif|bmp|avif|svg|ico|tiff?|jfif|heic|heif)$/i;

function isImageFile(file: File): boolean {
	if (file.type && file.type.startsWith("image/")) return true;
	return IMAGE_EXTENSION_PATTERN.test(file.name);
}

function replaceFileExtension(fileName: string, nextExt: string): string {
	const dotIndex = fileName.lastIndexOf(".");
	const base = dotIndex > 0 ? fileName.slice(0, dotIndex) : fileName;
	return `${base}.${nextExt}`;
}

async function loadImageElement(file: File): Promise<HTMLImageElement> {
	const objectUrl = URL.createObjectURL(file);
	try {
		return await new Promise<HTMLImageElement>((resolve, reject) => {
			const img = new Image();
			img.onload = () => resolve(img);
			img.onerror = () => reject(new Error("Could not decode image."));
			img.src = objectUrl;
		});
	} finally {
		URL.revokeObjectURL(objectUrl);
	}
}

async function canvasToBlob(
	canvas: HTMLCanvasElement,
	mimeType: "image/webp" | "image/png" | "image/jpeg",
	quality?: number,
): Promise<Blob | null> {
	return new Promise((resolve) => {
		canvas.toBlob((blob) => resolve(blob), mimeType, quality);
	});
}

async function convertImageToAllowedFormat(file: File): Promise<File> {
	if (typeof document === "undefined") {
		throw new Error("Choose a JPG, PNG, or WebP image.");
	}

	let width = 0;
	let height = 0;
	let drawSource: CanvasImageSource;
	let bitmap: ImageBitmap | null = null;

	try {
		if (typeof createImageBitmap === "function") {
			bitmap = await createImageBitmap(file);
			width = bitmap.width;
			height = bitmap.height;
			drawSource = bitmap;
		} else {
			const img = await loadImageElement(file);
			width = img.naturalWidth || img.width;
			height = img.naturalHeight || img.height;
			drawSource = img;
		}
	} catch {
		const img = await loadImageElement(file);
		width = img.naturalWidth || img.width;
		height = img.naturalHeight || img.height;
		drawSource = img;
	}

	try {
		if (!width || !height) {
			throw new Error("Invalid image dimensions.");
		}

		const canvas = document.createElement("canvas");
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext("2d");
		if (!ctx) {
			throw new Error("Could not initialize image converter.");
		}
		ctx.drawImage(drawSource, 0, 0, width, height);

		let blob = await canvasToBlob(canvas, "image/webp", 0.92);
		let ext = "webp";
		let targetType: "image/webp" | "image/png" | "image/jpeg" = "image/webp";

		if (!blob || blob.type !== "image/webp") {
			blob = await canvasToBlob(canvas, "image/png");
			ext = "png";
			targetType = "image/png";
		}

		if (!blob) {
			blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
			ext = "jpg";
			targetType = "image/jpeg";
		}

		if (!blob) {
			throw new Error("Failed to convert image to JPG, PNG, or WebP.");
		}

		return new File([blob], replaceFileExtension(file.name, ext), {
			type: targetType,
			lastModified: file.lastModified || Date.now(),
		});
	} finally {
		bitmap?.close();
	}
}

/**
 * Ensures an image file is in JPG, PNG, or WebP format and within the 10 MB limit.
 * Other browser-decodable image formats (GIF, BMP, AVIF, SVG, etc.) are converted
 * to WebP (with PNG/JPEG fallback) before uploading to the backend.
 */
export async function prepareImageForUpload(file: File): Promise<File> {
	if (!isImageFile(file)) {
		throw new Error("Please choose a valid image file.");
	}

	const prepared = ALLOWED_IMAGE_MIME_TYPES.has(file.type)
		? file
		: await convertImageToAllowedFormat(file);

	if (prepared.size > MAX_IMAGE_SIZE_BYTES) {
		throw new Error("Image size must be 10 MB or less.");
	}

	return prepared;
}
