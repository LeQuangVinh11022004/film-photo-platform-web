"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import axios from "axios";
import { BadgeDollarSign, Calendar, Check, Clock, Link2, MapPin, Plus, Trash2, Upload, X } from "lucide-react";
import {
    addMyProviderSpaceImage,
    deleteMyProviderSpaceImage,
} from "../api";
import { uploadProviderSpaceImage } from "../api/uploadImage";
import {
    assignMyProviderEquipmentToSpace,
    listMyProviderEquipment,
    listMyProviderSpaceEquipmentAssignments,
    removeMyProviderEquipmentFromSpace,
} from "@/features/provider-equipment/api";
import type {
    ProviderEquipment,
    ProviderEquipmentAssignment,
} from "@/features/provider-equipment";
import {
    listMyProviderDarkroomChemicalAssignments,
    removeMyProviderChemicalFromDarkroom,
} from "@/features/provider-chemical/api";
import type { ProviderChemicalAssignment } from "@/features/provider-chemical";
import {
    OPERATING_DAYS,
    parseOperatingHoursToRules,
} from "../operatingHours";
import { getSpaceConditionTone, getSpaceStatusTone } from "../utils";
import { ResolvedImage } from "@/shared/components/ResolvedImage";
import { prepareImageForUpload } from "@/shared/utils/imageUpload";
import type { ProviderSpace } from "../types";
import { Button, ModalActions } from "@/shared/components/Button";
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
    const [imageType, setImageType] = useState("INTERIOR");
    const [uploadingImage, setUploadingImage] = useState(false);
    const [imageError, setImageError] = useState("");
    const imageInputRef = useRef<HTMLInputElement | null>(null);
    const [pendingDeleteImageId, setPendingDeleteImageId] = useState<string | null>(null);
    const [deleteError, setDeleteError] = useState("");
    const [deleting, setDeleting] = useState(false);

    const [equipmentAssignments, setEquipmentAssignments] = useState<ProviderEquipmentAssignment[]>([]);
    const [chemicalAssignments, setChemicalAssignments] = useState<ProviderChemicalAssignment[]>([]);
    const [assignmentsLoading, setAssignmentsLoading] = useState(true);
    const [assignmentBusyKey, setAssignmentBusyKey] = useState<string | null>(null);
    const [assignmentError, setAssignmentError] = useState("");

    const [showAssignForm, setShowAssignForm] = useState(false);
    const [equipmentCatalog, setEquipmentCatalog] = useState<ProviderEquipment[]>([]);
    const [catalogLoading, setCatalogLoading] = useState(false);
    const [selectedEquipmentId, setSelectedEquipmentId] = useState("");
    const [assignQuantity, setAssignQuantity] = useState("1");
    const [assignIncludedInRate, setAssignIncludedInRate] = useState(false);
    const [assignOverridePrice, setAssignOverridePrice] = useState("");
    const [savingEquipmentAssign, setSavingEquipmentAssign] = useState(false);

    const isDarkroomSpace = space.type.toUpperCase() === "DARKROOM";

    useEffect(() => {
        let cancelled = false;
        Promise.all([
            listMyProviderSpaceEquipmentAssignments(space.spaceId).catch(() => []),
            isDarkroomSpace
                ? listMyProviderDarkroomChemicalAssignments(space.spaceId).catch(() => [])
                : Promise.resolve([] as ProviderChemicalAssignment[]),
        ])
            .then(([eqRows, chemRows]) => {
                if (cancelled) return;
                setEquipmentAssignments(eqRows);
                setChemicalAssignments(chemRows);
            })
            .finally(() => {
                if (!cancelled) setAssignmentsLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [space.spaceId, isDarkroomSpace]);

    function syncEquipmentDraftForSpace(eqId: string, currentRows = equipmentAssignments) {
        const existingRows = currentRows.filter((row) => row.equipmentId === eqId);
        if (existingRows.length > 0) {
            setAssignQuantity(String(existingRows.length));
            setAssignIncludedInRate(existingRows[0].isIncludedInSpaceRate);
            setAssignOverridePrice(
                existingRows[0].overrideRentalPrice != null
                    ? String(existingRows[0].overrideRentalPrice)
                    : "",
            );
        } else {
            setAssignQuantity("1");
            setAssignIncludedInRate(false);
            setAssignOverridePrice("");
        }
    }

    async function handleOpenAssignEquipmentForm() {
        setAssignmentError("");
        if (showAssignForm) {
            setShowAssignForm(false);
            return;
        }
        setShowAssignForm(true);
        if (equipmentCatalog.length > 0) return;
        setCatalogLoading(true);
        try {
            const res = await listMyProviderEquipment({ page: 1, pageSize: 100 });
            setEquipmentCatalog(res.items);
            const firstId = res.items[0]?.equipmentId ?? "";
            setSelectedEquipmentId(firstId);
            if (firstId) syncEquipmentDraftForSpace(firstId);
        } catch (err) {
            setAssignmentError(errorMessage(err));
        } finally {
            setCatalogLoading(false);
        }
    }

    async function handleSaveSpaceEquipmentAssignment(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!selectedEquipmentId || savingEquipmentAssign) return;
        const desiredQuantity = Number.parseInt(assignQuantity, 10);
        if (!Number.isFinite(desiredQuantity) || desiredQuantity < 1) {
            setAssignmentError("Quantity must be at least 1.");
            return;
        }
        const parsedOverride =
            assignOverridePrice.trim() === "" ? null : Number(assignOverridePrice);
        if (
            parsedOverride !== null &&
            (!Number.isFinite(parsedOverride) || parsedOverride < 0)
        ) {
            setAssignmentError("Override rental price must be zero or greater.");
            return;
        }

        setSavingEquipmentAssign(true);
        setAssignmentError("");
        try {
            const currentlyAssignedCount = equipmentAssignments.filter(
                (row) => row.equipmentId === selectedEquipmentId,
            ).length;
            if (desiredQuantity < currentlyAssignedCount) {
                await removeMyProviderEquipmentFromSpace(selectedEquipmentId, space.spaceId, {
                    quantity: currentlyAssignedCount - desiredQuantity,
                });
            }
            await assignMyProviderEquipmentToSpace(selectedEquipmentId, space.spaceId, {
                quantity: desiredQuantity,
                isIncludedInSpaceRate: assignIncludedInRate,
                overrideRentalPrice: assignIncludedInRate ? null : parsedOverride,
            });
            const refreshed = await listMyProviderSpaceEquipmentAssignments(space.spaceId);
            setEquipmentAssignments(refreshed);
            setShowAssignForm(false);
        } catch (err) {
            setAssignmentError(errorMessage(err));
        } finally {
            setSavingEquipmentAssign(false);
        }
    }

    async function handleUnassignSpaceEquipment(row: ProviderEquipmentAssignment) {
        const key = `eq-${row.unitId}`;
        setAssignmentBusyKey(key);
        setAssignmentError("");
        try {
            await removeMyProviderEquipmentFromSpace(row.equipmentId, space.spaceId, {
                unitIds: [row.unitId],
            });
            setEquipmentAssignments((prev) => prev.filter((item) => item.unitId !== row.unitId));
        } catch (err) {
            setAssignmentError(errorMessage(err));
        } finally {
            setAssignmentBusyKey(null);
        }
    }

    async function handleUnassignSpaceChemical(row: ProviderChemicalAssignment) {
        const key = `chem-${row.chemicalId}`;
        setAssignmentBusyKey(key);
        setAssignmentError("");
        try {
            await removeMyProviderChemicalFromDarkroom(row.chemicalId, space.spaceId);
            setChemicalAssignments((prev) => prev.filter((item) => item.chemicalId !== row.chemicalId));
        } catch (err) {
            setAssignmentError(errorMessage(err));
        } finally {
            setAssignmentBusyKey(null);
        }
    }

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

    async function handleImagesChange(fileList: FileList | null) {
        setImageError("");
        if (!fileList || fileList.length === 0) return;

        const files = Array.from(fileList);
        const validItems: ImagePreviewItem[] = [];
        const errors: string[] = [];

        for (const file of files) {
            try {
                const prepared = await prepareImageForUpload(file);
                validItems.push({
                    id: `${prepared.name}-${prepared.lastModified}-${Math.random().toString(36).slice(2, 9)}`,
                    file: prepared,
                    previewUrl: URL.createObjectURL(prepared),
                });
            } catch (err) {
                const msg = err instanceof Error ? err.message : "Could not process image.";
                errors.push(`"${file.name}": ${msg}`);
            }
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
            await addMyProviderSpaceImage(space.spaceId, imageUrl.trim(), imageType);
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

    const isDarkroom = space.type.toUpperCase() === "DARKROOM";
    const isStudio = space.type.toUpperCase() === "STUDIO";
    const formatVnd = (value?: number | null, suffix = "VND") =>
        value == null ? "Not set" : `${value.toLocaleString("vi-VN")} ${suffix}`;
    const formattedHourlyRate = formatVnd(space.hourlyRate, "VND/h");
    const mergedLocation = [
        space.floorNumber != null ? `Floor ${space.floorNumber}` : null,
        space.address?.trim() || null,
    ]
        .filter(Boolean)
        .join(", ");

    const renderBoolBadge = (value?: boolean | null, label?: string) => {
        if (value == null) return null;
        return value ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#e5f0e8] px-2.5 py-0.5 text-xs font-semibold text-[#2f603e]">
                <Check size={13} strokeWidth={2.5} />
                {label ?? "Yes"}
            </span>
        ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#f5e4e1] px-2.5 py-0.5 text-xs font-semibold text-[#a34d42]">
                <X size={13} strokeWidth={2.5} />
                {label ? `No ${label.toLowerCase()}` : "No"}
            </span>
        );
    };

    const operatingRules = parseOperatingHoursToRules(space.details?.operatingHours);
    const fallbackOperatingHours =
        operatingRules.length === 0 ? formatOperatingHours(space.details?.operatingHours) : null;

    const dayShortMap = new Map(OPERATING_DAYS.map((d) => [d.key, d.short]));

    const detailRows: Array<{ label: string; content: ReactNode }> = [];
    if (space.details) {
        const dims = [space.details.lengthM, space.details.widthM, space.details.heightM]
            .filter((value) => value != null)
            .join(" × ");
        if (dims) {
            detailRows.push({ label: "Dimensions", content: `${dims} m` });
        }

        const pushText = (label: string, raw: unknown) => {
            const text = formatAmenities(raw);
            if (text && text.trim()) {
                detailRows.push({ label, content: text });
            }
        };
        const pushBool = (label: string, value?: boolean | null) => {
            if (value != null) {
                detailRows.push({ label, content: renderBoolBadge(value) });
            }
        };

        if (isStudio || !isDarkroom) {
            pushText("Artistic style", space.details.artisticStyle);
            pushBool("Natural light", space.details.hasNaturalLight);
            pushBool("Blackout curtains", space.details.hasBlackoutCurtains);
            pushText("Backdrop types", space.details.backdropTypes);
            if (space.details.powerCapacityAmps != null) {
                detailRows.push({
                    label: "Power capacity",
                    content: `${space.details.powerCapacityAmps} A`,
                });
            }
            pushBool("Three-phase power", space.details.hasThreePhasePower);
            pushBool("Makeup room", space.details.hasMakeupRoom);
            pushText("Lighting", space.details.lightingConditions);
            pushText("Acoustics", space.details.acousticDetails);
        }

        if (isDarkroom || !isStudio) {
            pushText("Supported processes", space.details.supportedProcesses);
            pushText("Supported film formats", space.details.supportedFilmFormats);
            pushBool("Total light-tight", space.details.isTotalLightTight);
            pushText("Safelight types", space.details.safelightTypes);
            if (space.details.enlargerStationCount != null) {
                detailRows.push({
                    label: "Enlarger stations",
                    content: String(space.details.enlargerStationCount),
                });
            }
            pushText("Water supply", space.details.waterSupplyDetails);
            pushBool("Temp-controlled water", space.details.hasTempControlledWater);
            pushText("Ventilation", space.details.ventilationDetails);
            pushText("Chemical policy", space.details.chemicalPolicy);
            pushText("Safety equipment", space.details.safetyEquipment);
        }

        pushText("Usage policies", space.details.usagePolicies);
        pushText("Amenities", space.details.amenities);
    }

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
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#64665f]">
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
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] transition-colors hover:bg-[#f0f0ec]"
                    >
                        <X size={18} />
                    </button>
                </div>

                <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
                    {/* 1. Images */}
                    <section>
                        <div className="flex items-center justify-between gap-3">
                            <h3 className="text-sm font-semibold text-[#343630]">Images</h3>
                            <span className="text-xs text-[#64665f]">{space.images.length} images</span>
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
                                        <ResolvedImage
                                            src={image.imageUrl}
                                            alt={space.name}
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
                            <p className="mt-2 text-sm text-[#64665f]">No images have been added.</p>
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
                            <label htmlFor="space-image-type" className="sr-only">Image type</label>
                            <select
                                id="space-image-type"
                                value={imageType}
                                onChange={(event) => setImageType(event.target.value)}
                                className="h-10 shrink-0 rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15"
                            >
                                <option value="COVER">COVER</option>
                                <option value="INTERIOR">INTERIOR</option>
                                <option value="EQUIPMENT">EQUIPMENT</option>
                                <option value="AMENITY">AMENITY</option>
                                <option value="OTHER">OTHER</option>
                            </select>
                            <button
                                type="submit"
                                disabled={uploadingImage || !imageUrl.trim()}
                                className="h-10 shrink-0 rounded-md border border-[#d8d8d1] px-4 text-sm font-semibold text-[#343630] hover:bg-[#f7f7f3] disabled:opacity-60"
                            >
                                Add image URL
                            </button>
                        </form>

                        <form onSubmit={handleUploadImages} className="mt-3 space-y-3">
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                <label htmlFor="space-image-file" className="sr-only">
                                    Choose images from this device
                                </label>
                                <input
                                    ref={imageInputRef}
                                    id="space-image-file"
                                    type="file"
                                    accept="image/*"
                                    multiple
                                    onChange={(event) => void handleImagesChange(event.target.files)}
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

                            <p className="text-xs text-[#64665f]">
                                JPG, PNG, or WebP. Maximum 10 MB per file. You can select multiple images at once.
                            </p>
                        </form>
                    </section>

                    {/* 2. Core fields — 1 field per row */}
                    <section className="border-t border-[#eeeeea] pt-4">
                        <h3 className="mb-2 text-sm font-semibold text-[#343630]">Overview</h3>
                        <dl className="divide-y divide-[#eeeeea] rounded-lg border border-[#eeeeea] bg-[#fcfcfa]">
                            <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                                <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44 sm:pt-0.5">
                                    Location
                                </dt>
                                <dd className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 text-sm font-medium text-[#343630]">
                                    <span className="inline-flex items-start gap-1.5 wrap-break-word">
                                        <MapPin size={15} className="mt-0.5 shrink-0 text-[#39724b]" />
                                        <span>{mergedLocation || "Not set"}</span>
                                    </span>
                                    {renderBoolBadge(Boolean(space.hasElevator), "Elevator")}
                                </dd>
                            </div>

                            <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                                <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                                    Capacity
                                </dt>
                                <dd className="min-w-0 flex-1 text-sm font-medium text-[#343630]">
                                    {space.capacity == null ? "Not set" : `${space.capacity} people`}
                                </dd>
                            </div>

                            <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                                <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                                    Hourly rate
                                </dt>
                                <dd className="min-w-0 flex-1 text-sm font-semibold text-[#20221f]">
                                    {formattedHourlyRate}
                                </dd>
                            </div>

                            <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                                <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                                    Minimal booking hours
                                </dt>
                                <dd className="min-w-0 flex-1 text-sm font-medium text-[#343630]">
                                    {space.minBookingHours == null
                                        ? "Not set"
                                        : `${space.minBookingHours} ${space.minBookingHours === 1 ? "hour" : "hours"}`}
                                </dd>
                            </div>

                            <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                                <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                                    Security deposit
                                </dt>
                                <dd className="min-w-0 flex-1 text-sm font-medium text-[#343630]">
                                    {formatVnd(space.securityDeposit)}
                                </dd>
                            </div>

                            <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                                <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                                    Cleaning fee
                                </dt>
                                <dd className="min-w-0 flex-1 text-sm font-medium text-[#343630]">
                                    {formatVnd(space.cleaningFee)}
                                </dd>
                            </div>

                            <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                                <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                                    Status
                                </dt>
                                <dd className="min-w-0 flex-1">
                                    <span
                                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${getSpaceStatusTone(space.status)}`}
                                    >
                                        {space.status}
                                    </span>
                                </dd>
                            </div>

                            <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                                <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                                    Condition
                                </dt>
                                <dd className="min-w-0 flex-1">
                                    <span
                                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${getSpaceConditionTone(space.conditionStatus)}`}
                                    >
                                        {(space.conditionStatus || "GOOD").toUpperCase()}
                                    </span>
                                </dd>
                            </div>

                            {space.statusNote && (
                                <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                                    <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44 sm:pt-0.5">
                                        Condition note
                                    </dt>
                                    <dd className="min-w-0 flex-1 whitespace-pre-wrap text-sm text-[#343630]">
                                        {space.statusNote}
                                    </dd>
                                </div>
                            )}

                            <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                                <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44 sm:pt-0.5">
                                    Description
                                </dt>
                                <dd className="min-w-0 flex-1 whitespace-pre-wrap text-sm leading-6 text-[#686a64]">
                                    {space.description || "No description"}
                                </dd>
                            </div>
                        </dl>
                    </section>

                    {/* 3. Studio / Darkroom Details — 1 field per row */}
                    {(detailRows.length > 0 || operatingRules.length > 0 || fallbackOperatingHours) && (
                        <section className="border-t border-[#eeeeea] pt-4">
                            <h3 className="mb-2 text-sm font-semibold text-[#343630]">
                                {isDarkroom ? "Darkroom details" : isStudio ? "Studio details" : "Space details"}
                            </h3>
                            <dl className="divide-y divide-[#eeeeea] rounded-lg border border-[#eeeeea] bg-[#fcfcfa]">
                                {detailRows.map(({ label, content }) => (
                                    <div
                                        key={label}
                                        className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                                    >
                                        <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44 sm:pt-0.5">
                                            {label}
                                        </dt>
                                        <dd className="min-w-0 flex-1 whitespace-pre-wrap text-sm text-[#343630]">
                                            {content}
                                        </dd>
                                    </div>
                                ))}

                                {/* Formatted Operating Hours */}
                                {(operatingRules.length > 0 || fallbackOperatingHours) && (
                                    <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                                        <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44 sm:pt-1">
                                            Operating hours
                                        </dt>
                                        <dd className="min-w-0 flex-1">
                                            {operatingRules.length > 0 ? (
                                                <ul className="space-y-2">
                                                    {operatingRules.map((rule) => (
                                                        <li
                                                            key={rule.id}
                                                            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#e6e6df] bg-white px-3 py-2"
                                                        >
                                                            <div className="flex flex-wrap gap-1">
                                                                {rule.days.map((day) => (
                                                                    <span
                                                                        key={day}
                                                                        className="rounded bg-[#eef5f0] px-2 py-0.5 text-xs font-semibold text-[#2f603e]"
                                                                    >
                                                                        {dayShortMap.get(day) ?? day}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#20221f]">
                                                                <Clock size={13} className="text-[#64665f]" />
                                                                {rule.startTime} – {rule.endTime}
                                                            </span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            ) : (
                                                <p className="text-sm text-[#343630]">{fallbackOperatingHours}</p>
                                            )}
                                        </dd>
                                    </div>
                                )}
                            </dl>
                        </section>
                    )}

                    {/* 4. Assigned equipment & darkroom chemicals */}
                    <section className="border-t border-[#eeeeea] pt-4">
                        <div className="mb-2 flex items-center gap-2">
                            <Link2 size={15} className="text-[#39724b]" />
                            <h3 className="text-sm font-semibold text-[#343630]">
                                {isDarkroom
                                    ? `Assigned equipment (${equipmentAssignments.length}) & chemicals (${chemicalAssignments.length})`
                                    : `Assigned equipment (${equipmentAssignments.length})`}
                            </h3>
                        </div>

                        {assignmentError && (
                            <p
                                role="alert"
                                className="mb-2 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-xs text-[#9c4339]"
                            >
                                {assignmentError}
                            </p>
                        )}

                        {assignmentsLoading ? (
                            <p className="text-xs text-[#777973]">Loading assigned resources…</p>
                        ) : (
                            <div className="space-y-3">
                                <div className="rounded-lg border border-[#eeeeea] bg-[#fcfcfa] p-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#64665f]">
                                            Equipment units ({equipmentAssignments.length})
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => void handleOpenAssignEquipmentForm()}
                                            className="inline-flex h-7 items-center gap-1 rounded-md border border-[#39724b] bg-white px-2.5 text-xs font-semibold text-[#39724b] transition-colors hover:bg-[#eef5f0]"
                                        >
                                            <Plus size={13} />
                                            {showAssignForm ? "Cancel" : "Assign equipment"}
                                        </button>
                                    </div>

                                    {showAssignForm && (
                                        <form
                                            onSubmit={(event) => void handleSaveSpaceEquipmentAssignment(event)}
                                            className="mt-2.5 space-y-2.5 rounded-md border border-[#e0e0da] bg-white p-3"
                                        >
                                            {catalogLoading ? (
                                                <p className="text-xs text-[#777973]">Loading equipment catalog…</p>
                                            ) : equipmentCatalog.length === 0 ? (
                                                <p className="text-xs text-[#777973]">
                                                    No equipment items found in your catalog yet.
                                                </p>
                                            ) : (
                                                <>
                                                    <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_120px]">
                                                        <label className="grid gap-1 text-xs font-medium text-[#343630]">
                                                            Equipment
                                                            <select
                                                                value={selectedEquipmentId}
                                                                onChange={(event) => {
                                                                    const nextId = event.target.value;
                                                                    setSelectedEquipmentId(nextId);
                                                                    syncEquipmentDraftForSpace(nextId);
                                                                }}
                                                                className={fieldClassName}
                                                            >
                                                                {equipmentCatalog.map((eq) => {
                                                                    const activeUnits = (eq.units ?? []).filter(
                                                                        (u) =>
                                                                            u.status.toUpperCase() === "ACTIVE" &&
                                                                            u.conditionStatus.toUpperCase() === "GOOD",
                                                                    ).length;
                                                                    return (
                                                                        <option key={eq.equipmentId} value={eq.equipmentId}>
                                                                            {eq.name} ({activeUnits} GOOD/ACTIVE)
                                                                        </option>
                                                                    );
                                                                })}
                                                            </select>
                                                        </label>
                                                        <label className="grid gap-1 text-xs font-medium text-[#343630]">
                                                            Quantity
                                                            <input
                                                                type="number"
                                                                required
                                                                min={1}
                                                                step={1}
                                                                value={assignQuantity}
                                                                onChange={(event) => setAssignQuantity(event.target.value)}
                                                                className={fieldClassName}
                                                            />
                                                        </label>
                                                    </div>

                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#343630]">
                                                            <input
                                                                type="checkbox"
                                                                checked={assignIncludedInRate}
                                                                onChange={(event) =>
                                                                    setAssignIncludedInRate(event.target.checked)
                                                                }
                                                                className="h-4 w-4 rounded border-[#d8d8d1] accent-[#39724b]"
                                                            />
                                                            Included in space hourly rate
                                                        </label>
                                                        {!assignIncludedInRate && (
                                                            <input
                                                                type="number"
                                                                min={0}
                                                                step="1000"
                                                                value={assignOverridePrice}
                                                                onChange={(event) =>
                                                                    setAssignOverridePrice(event.target.value)
                                                                }
                                                                placeholder="Override price (VND, optional)"
                                                                className="h-9 w-full rounded-md border border-[#d8d8d1] bg-white px-2.5 text-xs text-[#343630] outline-none focus:border-[#39724b] sm:w-56"
                                                            />
                                                        )}
                                                    </div>

                                                    <div className="flex justify-end gap-2">
                                                        <Button
                                                            type="button"
                                                            variant="secondary"
                                                            size="sm"
                                                            disabled={savingEquipmentAssign}
                                                            onClick={() => setShowAssignForm(false)}
                                                        >
                                                            Cancel
                                                        </Button>
                                                        <Button
                                                            type="submit"
                                                            variant="primary"
                                                            size="sm"
                                                            disabled={savingEquipmentAssign || !selectedEquipmentId}
                                                        >
                                                            {savingEquipmentAssign ? "Saving…" : "Save assignment"}
                                                        </Button>
                                                    </div>
                                                </>
                                            )}
                                        </form>
                                    )}

                                    {equipmentAssignments.length === 0 ? (
                                        <p className="mt-1 text-xs text-[#777973]">
                                            No equipment units assigned to this space yet.
                                        </p>
                                    ) : (
                                        <ul className="mt-2 divide-y divide-[#eeeeea] rounded-md border border-[#eeeeea] bg-white">
                                            {equipmentAssignments.map((row) => (
                                                <li
                                                    key={row.unitId}
                                                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                                                >
                                                    <div className="min-w-0">
                                                        <p className="font-semibold text-[#20221f]">
                                                            {row.equipmentName}{" "}
                                                            <span className="font-mono font-normal text-[#686a64]">
                                                                ({row.serialNumber})
                                                            </span>
                                                        </p>
                                                        <p className="text-[#686a64]">
                                                            {row.isIncludedInSpaceRate
                                                                ? "Included in space rate"
                                                                : row.overrideRentalPrice != null
                                                                  ? `${row.overrideRentalPrice.toLocaleString("vi-VN")} VND override`
                                                                  : "Base equipment rental rate"}
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        disabled={assignmentBusyKey === `eq-${row.unitId}`}
                                                        onClick={() => void handleUnassignSpaceEquipment(row)}
                                                        aria-label={`Remove ${row.equipmentName} (${row.serialNumber})`}
                                                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#a34d42] hover:bg-[#fbefed] disabled:opacity-50"
                                                    >
                                                        <Trash2 size={13} />
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>

                                {isDarkroom && (
                                    <div className="rounded-lg border border-[#eeeeea] bg-[#fcfcfa] p-3">
                                        <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#64665f]">
                                            Darkroom chemicals ({chemicalAssignments.length})
                                        </p>
                                        {chemicalAssignments.length === 0 ? (
                                            <p className="mt-1 text-xs text-[#777973]">
                                                No chemicals assigned to this darkroom yet.
                                            </p>
                                        ) : (
                                            <ul className="mt-2 divide-y divide-[#eeeeea] rounded-md border border-[#eeeeea] bg-white">
                                                {chemicalAssignments.map((row) => (
                                                    <li
                                                        key={row.chemicalId}
                                                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                                                    >
                                                        <div className="min-w-0">
                                                            <p className="font-semibold text-[#20221f]">
                                                                {row.chemicalName}
                                                            </p>
                                                            <p className="text-[#686a64]">
                                                                {row.isIncludedInSpaceRate
                                                                    ? "Included in darkroom rate"
                                                                    : "Paid add-on per unit"}
                                                            </p>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            disabled={assignmentBusyKey === `chem-${row.chemicalId}`}
                                                            onClick={() => void handleUnassignSpaceChemical(row)}
                                                            aria-label={`Remove ${row.chemicalName}`}
                                                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#a34d42] hover:bg-[#fbefed] disabled:opacity-50"
                                                        >
                                                            <Trash2 size={13} />
                                                        </button>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </section>
                </div>

                <ModalActions className="flex-wrap px-5 py-4 sm:px-6">
                    <Button
                        type="button"
                        variant="dangerOutline"
                        className="sm:mr-auto"
                        onClick={() => onDelete(space)}
                    >
                        <Trash2 size={15} />
                        Delete space
                    </Button>
                    <Link
                        href={`/provider/pricing-policies?spaceId=${encodeURIComponent(space.spaceId)}`}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-[#39724b] bg-white px-4 text-sm font-semibold text-[#39724b] transition-colors hover:bg-[#eef5f0]"
                    >
                        <BadgeDollarSign size={15} />
                        Pricing rules
                    </Link>
                    {onManageAvailability && (
                        <Button
                            type="button"
                            variant="outlinePrimary"
                            onClick={() => onManageAvailability(space)}
                        >
                            <Calendar size={15} />
                            Availability
                        </Button>
                    )}
                    <Button type="button" variant="outlinePrimary" onClick={() => onEdit(space)}>
                        Edit space
                    </Button>
                    <Button type="button" variant="dark" onClick={onClose}>
                        Close
                    </Button>
                </ModalActions>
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
