"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import axios from "axios";
import { Calendar, Trash2, Upload, X } from "lucide-react";
import {
    addMyProviderSpaceImage,
    deleteMyProviderSpaceImage,
} from "../api";
import { uploadProviderSpaceImage } from "../api/uploadImage";
import { providerSpaceImageUrl } from "../imageUrl";
import type { ProviderSpace } from "../types";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";

type ImagePreviewItem = {
    id: string;
    file: File;
    previewUrl: string;
};

const fieldClassName =
    "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

function errorMessage(error: unknown) {
    if (axios.isAxiosError(error)) {
        const data = error.response?.data as { message?: string } | undefined;
        return (
            data?.message ??
            (error.response
                ? "The request failed. Please try again."
                : "Cannot reach the backend. Check that the API is running.")
        );
    }
    if (error instanceof Error) return error.message;
    return "Something went wrong. Please try again.";
}

function humanizeKey(key: string): string {
    return key
        .replace(/([A-Z])/g, " $1")
        .replace(/^./, (str) => str.toUpperCase())
        .trim();
}

function formatAmenities(amenities?: unknown): string | null {
    if (!amenities) return null;
    if (Array.isArray(amenities)) {
        const items = amenities.map(String).map((s) => s.trim()).filter(Boolean);
        return items.length ? items.join(", ") : null;
    }
    if (typeof amenities === "string") {
        const trimmed = amenities.trim();
        if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
            try {
                return formatAmenities(JSON.parse(trimmed));
            } catch {
                return trimmed;
            }
        }
        return trimmed || null;
    }
    if (typeof amenities === "object") {
        const items: string[] = [];
        for (const [key, value] of Object.entries(amenities as Record<string, unknown>)) {
            const label = humanizeKey(key);
            if (value === true) {
                items.push(label);
            } else if (value === false || value == null) {
                continue;
            } else if (Array.isArray(value)) {
                const sub = value.map(String).map((s) => s.trim()).filter(Boolean).join(", ");
                items.push(sub ? `${label}: ${sub}` : label);
            } else if (typeof value === "object") {
                const nested = formatAmenities(value);
                if (nested) items.push(`${label}: ${nested}`);
            } else {
                items.push(`${label}: ${String(value)}`);
            }
        }
        return items.length ? items.join(", ") : null;
    }
    return String(amenities);
}

function formatOperatingHours(hours?: unknown): string | null {
    if (!hours) return null;
    if (typeof hours === "string") {
        const trimmed = hours.trim();
        if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
            try {
                return formatOperatingHours(JSON.parse(trimmed));
            } catch {
                return trimmed;
            }
        }
        return trimmed || null;
    }
    if (typeof hours === "object") {
        const items: string[] = [];
        for (const [day, time] of Object.entries(hours as Record<string, unknown>)) {
            if (!time) continue;
            const dayLabel = day.charAt(0).toUpperCase() + day.slice(1);
            if (typeof time === "string" || typeof time === "number") {
                items.push(`${dayLabel}: ${time}`);
            } else if (typeof time === "object") {
                items.push(`${dayLabel}: ${JSON.stringify(time)}`);
            }
        }
        return items.length ? items.join(" | ") : null;
    }
    return String(hours);
}

export function ProviderSpaceDetailsDialog({
    space,
    onClose,
    onEdit,
    onDelete,
    onManageAvailability,
    onRefresh,
    onUpdated,
}: {
    space: ProviderSpace;
    onClose: () => void;
    onEdit: (space: ProviderSpace) => void;
    onDelete: (space: ProviderSpace) => void;
    onManageAvailability?: (space: ProviderSpace) => void;
    onRefresh: (spaceId: string) => Promise<void>;
    onUpdated: () => Promise<void>;
}) {
    const [imagePreviews, setImagePreviews] = useState<ImagePreviewItem[]>([]);
    const imagePreviewsRef = useRef<ImagePreviewItem[]>([]);
    const [imageUrl, setImageUrl] = useState("");
    const [uploadingImage, setUploadingImage] = useState(false);
    const [imageError, setImageError] = useState("");
    const imageInputRef = useRef<HTMLInputElement | null>(null);
    const [pendingDeleteImageId, setPendingDeleteImageId] = useState<string | null>(null);
    const [deleteError, setDeleteError] = useState("");
    const [deleting, setDeleting] = useState(false);

    useEffect(() => {
        imagePreviewsRef.current = imagePreviews;
    }, [imagePreviews]);

    useEffect(() => {
        return () => {
            imagePreviewsRef.current.forEach((item) => {
                URL.revokeObjectURL(item.previewUrl);
            });
        };
    }, []);

    function handleImagesChange(fileList: FileList | null) {
        setImageError("");
        if (!fileList || fileList.length === 0) return;

        const files = Array.from(fileList);
        const validItems: ImagePreviewItem[] = [];
        const errors: string[] = [];

        for (const file of files) {
            if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                errors.push(`"${file.name}" is not a JPG, PNG, or WebP image.`);
                continue;
            }
            if (file.size > 10 * 1024 * 1024) {
                errors.push(`"${file.name}" exceeds 10 MB.`);
                continue;
            }
            validItems.push({
                id: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 9)}`,
                file,
                previewUrl: URL.createObjectURL(file),
            });
        }

        if (errors.length > 0) {
            setImageError(errors.join(" "));
        }
        if (validItems.length > 0) {
            setImagePreviews((current) => [...current, ...validItems]);
        }
        if (imageInputRef.current) {
            imageInputRef.current.value = "";
        }
    }

    function handleRemovePreview(indexToRemove: number) {
        setImagePreviews((current) => {
            const item = current[indexToRemove];
            if (item) {
                URL.revokeObjectURL(item.previewUrl);
            }
            return current.filter((_, index) => index !== indexToRemove);
        });
        if (imageInputRef.current) {
            imageInputRef.current.value = "";
        }
    }

    async function handleUploadImages(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (imagePreviews.length === 0) return;
        setUploadingImage(true);
        setImageError("");
        try {
            const results = await Promise.allSettled(
                imagePreviews.map((item) => uploadProviderSpaceImage(space.spaceId, item.file)),
            );

            const failedItems: ImagePreviewItem[] = [];
            const errors: string[] = [];
            let successCount = 0;

            results.forEach((result, index) => {
                const item = imagePreviews[index];
                if (result.status === "fulfilled") {
                    successCount += 1;
                    if (item) URL.revokeObjectURL(item.previewUrl);
                } else {
                    if (item) failedItems.push(item);
                    errors.push(errorMessage(result.reason));
                }
            });

            setImagePreviews(failedItems);
            if (imageInputRef.current) imageInputRef.current.value = "";

            if (successCount > 0) {
                await onRefresh(space.spaceId);
                await onUpdated();
            }

            if (errors.length > 0) {
                setImageError(
                    successCount > 0
                        ? `Uploaded ${successCount}/${results.length} images. Failed: ${errors.join("; ")}`
                        : errors.join("; "),
                );
            }
        } catch (error) {
            setImageError(errorMessage(error));
        } finally {
            setUploadingImage(false);
        }
    }

    async function handleAddImageUrl(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        let parsedUrl: URL;
        try {
            parsedUrl = new URL(imageUrl.trim());
        } catch {
            setImageError("Enter a valid HTTP or HTTPS image URL.");
            return;
        }
        if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
            setImageError("Enter a valid HTTP or HTTPS image URL.");
            return;
        }
        setUploadingImage(true);
        setImageError("");
        try {
            await addMyProviderSpaceImage(space.spaceId, imageUrl.trim());
            setImageUrl("");
            try {
                await onRefresh(space.spaceId);
                await onUpdated();
            } catch {
                setImageError("The image was added, but the list could not be refreshed. Reopen this space to see it.");
            }
        } catch (error) {
            setImageError(errorMessage(error));
        } finally {
            setUploadingImage(false);
        }
    }

    async function confirmDeleteImage() {
        if (!pendingDeleteImageId) return;
        setDeleting(true);
        setDeleteError("");
        try {
            await deleteMyProviderSpaceImage(space.spaceId, pendingDeleteImageId);
            await onRefresh(space.spaceId);
            await onUpdated();
            setPendingDeleteImageId(null);
        } catch (error) {
            setDeleteError(errorMessage(error));
        } finally {
            setDeleting(false);
        }
    }

    const formattedHourlyRate =
        space.hourlyRate == null ? "Not set" : `${space.hourlyRate.toLocaleString("vi-VN")} VND/h`;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/40 p-3 sm:p-4"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="space-detail-title"
                className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl sm:max-h-[calc(100dvh-2rem)]"
            >
                <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#eeeeea] px-5 py-4 sm:px-6">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#777973]">
                            {space.type} · {space.spaceId.slice(0, 8)}
                        </p>
                        <h2 id="space-detail-title" className="mt-1 text-xl font-semibold text-[#20221f]">
                            {space.name}
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close space details"
                        className="flex h-9 w-9 items-center justify-center rounded-md text-[#777973] transition-colors hover:bg-[#f0f0ec]"
                    >
                        <X size={18} />
                    </button>
                </div>

                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
                    <dl className="grid gap-x-6 sm:grid-cols-2">
                        {[
                            ["Type", space.type],
                            ["Address", space.address],
                            ["Capacity", space.capacity == null ? "Not set" : `${space.capacity} people`],
                            ["Hourly rate", formattedHourlyRate],
                            ["Status", space.status],
                        ].map(([label, value]) => (
                            <div key={label} className="border-b border-[#eeeeea] py-3">
                                <dt className="text-xs text-[#777973]">{label}</dt>
                                <dd className="mt-1 wrap-break-word text-sm font-medium text-[#343630]">{value}</dd>
                            </div>
                        ))}
                    </dl>

                    <div>
                        <p className="text-sm font-semibold text-[#343630]">Description</p>
                        <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#686a64]">
                            {space.description || "No description"}
                        </p>
                    </div>

                    {space.details && (
                        <dl className="grid gap-x-6 sm:grid-cols-2">
                            <dt className="text-sm font-semibold text-[#343630] sm:col-span-2">Space details</dt>
                            {[
                                [
                                    "Dimensions",
                                    [space.details.lengthM, space.details.widthM, space.details.heightM]
                                        .filter((value) => value != null)
                                        .join(" × ") +
                                        (space.details.lengthM != null || space.details.widthM != null || space.details.heightM != null ? " m" : ""),
                                ],
                                ["Artistic style", formatAmenities(space.details.artisticStyle)],
                                ["Supported processes", formatAmenities(space.details.supportedProcesses)],
                                ["Lighting", formatAmenities(space.details.lightingConditions)],
                                ["Ventilation", formatAmenities(space.details.ventilationDetails)],
                                ["Acoustics", formatAmenities(space.details.acousticDetails)],
                                ["Usage policies", formatAmenities(space.details.usagePolicies)],
                                ["Amenities", formatAmenities(space.details.amenities)],
                                ["Operating hours", formatOperatingHours(space.details.operatingHours)],
                            ]
                                .filter(([, value]) => Boolean(value && String(value).trim() && String(value).trim() !== "m"))
                                .map(([label, value]) => (
                                    <div key={label} className="border-b border-[#eeeeea] py-2">
                                        <dt className="text-xs text-[#777973]">{label}</dt>
                                        <dd className="mt-1 whitespace-pre-wrap text-sm text-[#343630]">
                                            {String(value)}
                                        </dd>
                                    </div>
                                ))}
                        </dl>
                    )}

                    <section className="border-t border-[#eeeeea] pt-4">
                        <div className="flex items-center justify-between gap-3">
                            <h3 className="text-sm font-semibold text-[#343630]">Images</h3>
                            <span className="text-xs text-[#777973]">{space.images.length} images</span>
                        </div>
                        {imageError && (
                            <p
                                role="alert"
                                className="mt-3 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339]"
                            >
                                {imageError}
                            </p>
                        )}
                        {space.images.length ? (
                            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                                {space.images.map((image) => (
                                    <div
                                        key={image.imageId}
                                        className="group relative aspect-4/3 overflow-hidden rounded-md bg-[#f0f0ec]"
                                    >
                                        <img
                                            src={providerSpaceImageUrl(image.imageUrl)}
                                            alt={space.name}
                                            onError={(e) => {
                                                e.currentTarget.src = "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=900&q=80";
                                            }}
                                            className="h-full w-full object-cover"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setDeleteError("");
                                                setPendingDeleteImageId(image.imageId);
                                            }}
                                            aria-label="Delete image"
                                            title="Delete image"
                                            className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-md bg-white/95 text-[#a34d42] shadow-sm hover:bg-white"
                                        >
                                            <Trash2 size={15} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="mt-2 text-sm text-[#777973]">No images have been added.</p>
                        )}

                        <form onSubmit={handleAddImageUrl} className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                            <label htmlFor="space-image-url" className="sr-only">Image URL</label>
                            <input
                                id="space-image-url"
                                type="url"
                                required
                                maxLength={1000}
                                value={imageUrl}
                                onChange={(event) => setImageUrl(event.target.value)}
                                placeholder="https://example.com/image.jpg"
                                className={`${fieldClassName} min-w-0 flex-1`}
                            />
                            <button
                                type="submit"
                                disabled={uploadingImage || !imageUrl.trim()}
                                className="h-10 shrink-0 rounded-md border border-[#d8d8d1] px-4 text-sm font-semibold text-[#343630] hover:bg-[#f7f7f3] disabled:opacity-60"
                            >
                                Add image URL
                            </button>
                        </form>

                        <form onSubmit={handleUploadImages} className="mt-4 space-y-3">
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                <label htmlFor="space-image-file" className="sr-only">
                                    Choose images from this device
                                </label>
                                <input
                                    ref={imageInputRef}
                                    id="space-image-file"
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    multiple
                                    onChange={(event) => handleImagesChange(event.target.files)}
                                    className="min-w-0 flex-1 rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm text-[#343630] file:mr-3 file:rounded file:border-0 file:bg-[#f0f0ec] file:px-3 file:py-1 file:text-sm file:font-medium"
                                />
                                <button
                                    type="submit"
                                    disabled={uploadingImage || imagePreviews.length === 0}
                                    className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white hover:bg-[#2f603e] disabled:opacity-60"
                                >
                                    <Upload size={15} />
                                    {uploadingImage
                                        ? "Uploading…"
                                        : imagePreviews.length > 1
                                          ? `Upload ${imagePreviews.length} images`
                                          : "Upload image"}
                                </button>
                            </div>

                            {imagePreviews.length > 0 && (
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                    {imagePreviews.map((item, index) => (
                                        <div
                                            key={item.id}
                                            className="group relative aspect-4/3 overflow-hidden rounded-md bg-[#f0f0ec]"
                                        >
                                            <img
                                                src={item.previewUrl}
                                                alt={`Selected preview ${index + 1}`}
                                                className="h-full w-full object-cover"
                                            />
                                            <button
                                                type="button"
                                                disabled={uploadingImage}
                                                onClick={() => handleRemovePreview(index)}
                                                aria-label="Remove selected image"
                                                title="Remove selected image"
                                                className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-md bg-white/95 text-[#a34d42] shadow-sm hover:bg-white disabled:opacity-50"
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <p className="text-xs text-[#777973]">
                                JPG, PNG, or WebP. Maximum 10 MB per file. You can select multiple images at once.
                            </p>
                        </form>
                    </section>
                </div>

                <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-[#eeeeea] px-5 py-4 sm:px-6">
                    <button
                        type="button"
                        onClick={() => onDelete(space)}
                        className="mr-auto inline-flex h-9 items-center gap-2 rounded-md border border-[#e6c3bd] px-3 text-sm font-semibold text-[#a34d42] hover:bg-[#fbefed]"
                    >
                        <Trash2 size={15} />
                        Delete space
                    </button>
                    {onManageAvailability && (
                        <button
                            type="button"
                            onClick={() => onManageAvailability(space)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#39724b] px-4 text-sm font-semibold text-[#39724b] hover:bg-[#e5f0e8]"
                        >
                            <Calendar size={15} />
                            Availability
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => onEdit(space)}
                        className="h-9 rounded-md border border-[#39724b] px-4 text-sm font-semibold text-[#39724b] hover:bg-[#f3f5ef]"
                    >
                        Edit space
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className="h-9 rounded-md bg-[#20221f] px-4 text-sm font-semibold text-white hover:bg-[#393b36]"
                    >
                        Close
                    </button>
                </div>
            </section>

            {pendingDeleteImageId && (
                <ConfirmDeleteDialog
                    title="Delete this image?"
                    description={`This image from “${space.name}” will be permanently deleted.`}
                    error={deleteError || undefined}
                    confirming={deleting}
                    onCancel={() => {
                        if (!deleting) setPendingDeleteImageId(null);
                    }}
                    onConfirm={() => void confirmDeleteImage()}
                />
            )}
        </div>
    );
}
