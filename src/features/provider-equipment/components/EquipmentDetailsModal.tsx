"use client";

import { useRef, useState } from "react";
import axios from "axios";
import { ImagePlus, Trash2, X } from "lucide-react";
import type { ProviderEquipment } from "@/features/provider-equipment";
import {
  addMyProviderEquipmentImage,
  deleteMyProviderEquipmentImage,
  deleteMyProviderEquipmentImageById,
} from "@/features/provider-equipment/api";
import { ResolvedImage } from "@/shared/components/ResolvedImage";
import { Button, ModalActions } from "@/shared/components/Button";

type Props = {
  equipment: ProviderEquipment | null;
  spaceName?: string;
  onClose: () => void;
  onEdit: (equipment: ProviderEquipment) => void;
  onManageAvailability?: (equipment: ProviderEquipment) => void;
  onUpdated?: (equipment: ProviderEquipment) => void;
};

function formatPrice(value: number | null) {
  if (value == null) return "—";
  return `${value.toLocaleString("vi-VN")} VND`;
}

function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    return data?.message ?? "Image action failed. Please try again.";
  }
  if (error instanceof Error) return error.message;
  return "Image action failed. Please try again.";
}

type ParsedSpecifications =
  | { kind: "empty" }
  | { kind: "entries"; items: Array<{ label: string; value: string }> }
  | { kind: "text"; text: string };

function formatSpecLabel(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (!trimmed) return "";
  const spaced = trimmed.includes(" ")
    ? trimmed
    : trimmed
        .replace(/[_-]+/g, " ")
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/\s+/g, " ")
        .trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function parseSpecifications(raw: string | null | undefined): ParsedSpecifications {
  if (!raw || !raw.trim()) return { kind: "empty" };
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const items = Object.entries(parsed as Record<string, unknown>)
        .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== "")
        .map(([k, v]) => ({
          label: formatSpecLabel(k),
          value: Array.isArray(v) ? v.map(String).join(", ") : String(v).trim(),
        }));
      if (items.length > 0) return { kind: "entries", items };
      return { kind: "empty" };
    }
  } catch {
    // Plain text specifications
  }
  return { kind: "text", text: raw.trim() };
}

export function EquipmentDetailsModal({
  equipment,
  spaceName,
  onClose,
  onEdit,
  onManageAvailability,
  onUpdated,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState("");

  if (!equipment) return null;

  async function handleUploadImages(files: FileList | null) {
    if (!files || files.length === 0 || !equipment) return;
    setImageBusy(true);
    setImageError("");
    try {
      let latest = equipment;
      for (const file of Array.from(files)) {
        latest = await addMyProviderEquipmentImage(equipment.equipmentId, file);
      }
      onUpdated?.(latest);
    } catch (err) {
      setImageError(errorMessage(err));
    } finally {
      setImageBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleDeleteImageById(imageId: string) {
    if (!equipment) return;
    setImageBusy(true);
    setImageError("");
    try {
      const updated = await deleteMyProviderEquipmentImageById(
        equipment.equipmentId,
        imageId,
      );
      onUpdated?.(updated);
    } catch (err) {
      setImageError(errorMessage(err));
    } finally {
      setImageBusy(false);
    }
  }

  async function handleDeleteLegacyImage() {
    if (!equipment) return;
    setImageBusy(true);
    setImageError("");
    try {
      await deleteMyProviderEquipmentImage(equipment.equipmentId);
      onUpdated?.({ ...equipment, imageUrl: null });
    } catch (err) {
      setImageError(errorMessage(err));
    } finally {
      setImageBusy(false);
    }
  }

  const galleryImages = equipment.images ?? [];

  const summaryItems: [string, string][] = [
    ["Space", `${spaceName ?? equipment.spaceId} (${equipment.spaceType})`],
    ["Equipment type", equipment.equipmentType],
    ["Category", equipment.category],
    ["Serial number", equipment.serialNumber || "—"],
    ["Variant", equipment.variant || "—"],
    ["Rental price", formatPrice(equipment.rentalPrice)],
    ["Condition", equipment.conditionStatus],
    ["Status", equipment.status],
  ];

  const specifications = parseSpecifications(equipment.specificationsJson);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/35 p-3 sm:p-4"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="equipment-detail-title"
        className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl sm:max-h-[calc(100dvh-2rem)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#eeeeea] px-5 py-4 sm:px-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#64665f]">
              Equipment details ·{" "}
              <span className="font-mono normal-case" title={equipment.equipmentId}>
                #{equipment.equipmentId.slice(0, 8)}
              </span>
            </p>
            <h2 id="equipment-detail-title" className="mt-1 text-xl font-semibold text-[#20221f]">
              {equipment.name}
            </h2>
            <p className="mt-1 text-sm text-[#64665f]">
              {equipment.category}
              {equipment.variant ? ` · ${equipment.variant}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close equipment details"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] transition-colors hover:bg-[#f0f0ec]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
          {/* Equipment images */}
          <div className="space-y-3 rounded-lg border border-[#e8e8e2] bg-[#fafaf8] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                  Equipment photos ({galleryImages.length > 0 ? galleryImages.length : equipment.imageUrl ? 1 : 0})
                </p>
                <p className="mt-0.5 text-xs text-[#64665f]">
                  JPG, PNG, or WebP up to 10 MB per image.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(event) => void handleUploadImages(event.target.files)}
                />
                <button
                  type="button"
                  disabled={imageBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#d8d8d1] bg-white px-3 text-xs font-semibold text-[#343630] hover:bg-[#f0f0ec] disabled:opacity-50"
                >
                  <ImagePlus size={14} />
                  {imageBusy ? "Uploading…" : "Add photos"}
                </button>
              </div>
            </div>

            {imageError && (
              <p role="alert" className="text-xs text-[#a34d42]">
                {imageError}
              </p>
            )}

            {galleryImages.length > 0 ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {galleryImages.map((img) => (
                  <div
                    key={img.imageId}
                    className="group relative aspect-4/3 overflow-hidden rounded-md border border-[#e0e0da] bg-[#f0f0ec]"
                  >
                    <ResolvedImage
                      src={img.imageUrl}
                      alt={equipment.name}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      disabled={imageBusy}
                      onClick={() => void handleDeleteImageById(img.imageId)}
                      aria-label="Remove photo"
                      title="Remove photo"
                      className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-md bg-white/90 text-[#a34d42] shadow-xs transition-colors hover:bg-[#fbefed] disabled:opacity-50"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            ) : equipment.imageUrl ? (
              <div className="flex items-center gap-3">
                <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-md border border-[#e0e0da] bg-[#f0f0ec]">
                  <ResolvedImage
                    src={equipment.imageUrl}
                    alt={equipment.name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <button
                  type="button"
                  disabled={imageBusy}
                  onClick={() => void handleDeleteLegacyImage()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#e6c3bd] bg-white px-3 text-xs font-semibold text-[#a34d42] hover:bg-[#fbefed] disabled:opacity-50"
                >
                  <Trash2 size={14} />
                  Remove
                </button>
              </div>
            ) : (
              <p className="text-xs text-[#777973]">No photos uploaded yet.</p>
            )}
          </div>

          <dl className="grid gap-3 rounded-lg border border-[#eeeeea] bg-[#fcfcfa] p-4 text-sm sm:grid-cols-2">
            {summaryItems.map(([label, value]) => (
              <div key={label} className="space-y-0.5">
                <dt className="text-xs font-medium text-[#64665f]">{label}</dt>
                <dd className="font-medium text-[#20221f]">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="space-y-3 text-sm">
            <div className="rounded-lg border border-[#eeeeea] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                  Specifications
                </p>
                {specifications.kind === "entries" && (
                  <span className="text-xs text-[#6e7069]">
                    {specifications.items.length}{" "}
                    {specifications.items.length === 1 ? "spec" : "specs"}
                  </span>
                )}
              </div>
              {specifications.kind === "empty" ? (
                <p className="mt-1.5 text-[#64665f]">—</p>
              ) : specifications.kind === "text" ? (
                <p className="mt-1.5 whitespace-pre-line text-[#343630]">
                  {specifications.text}
                </p>
              ) : (
                <dl className="mt-2.5 divide-y divide-[#f0f0ec]">
                  {specifications.items.map((item) => (
                    <div
                      key={item.label}
                      className="grid grid-cols-1 gap-0.5 py-2 first:pt-0 last:pb-0 sm:grid-cols-[165px_1fr] sm:items-baseline sm:gap-4"
                    >
                      <dt className="text-xs font-medium text-[#64665f]">
                        {item.label}
                      </dt>
                      <dd className="break-words text-sm leading-5 text-[#20221f]">
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
            <div className="rounded-lg border border-[#eeeeea] p-3.5">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                Description
              </p>
              <p className="mt-1 whitespace-pre-line text-[#343630]">
                {equipment.description || "—"}
              </p>
            </div>
            {equipment.statusNote && (
              <div className="rounded-lg border border-[#eeeeea] p-3.5">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                  Status note
                </p>
                <p className="mt-1 text-[#343630]">{equipment.statusNote}</p>
              </div>
            )}
          </div>
        </div>

        <ModalActions className="px-5 py-4 sm:px-6">
          {onManageAvailability && (
            <Button
              type="button"
              variant="outlinePrimary"
              onClick={() => onManageAvailability(equipment)}
            >
              Availability
            </Button>
          )}
          <Button type="button" variant="outlinePrimary" onClick={() => onEdit(equipment)}>
            Edit
          </Button>
          <Button type="button" variant="dark" onClick={onClose}>
            Close
          </Button>
        </ModalActions>
      </section>
    </div>
  );
}
