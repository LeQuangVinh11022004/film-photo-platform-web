"use client";

import { useRef, useState } from "react";
import axios from "axios";
import { ImagePlus, Trash2, X } from "lucide-react";
import type { ProviderEquipment } from "@/features/equipment";
import {
  deleteMyProviderEquipmentImage,
  uploadMyProviderEquipmentImage,
} from "@/features/equipment/api";
import { ResolvedImage } from "@/shared/components/ResolvedImage";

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

function formatSpecifications(raw: string | null | undefined): string {
  if (!raw || !raw.trim()) return "—";
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const entries = Object.entries(parsed as Record<string, unknown>)
        .filter(([, v]) => v !== null && v !== undefined && v !== "")
        .map(([k, v]) => {
          const label = k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()).trim();
          const val = Array.isArray(v) ? v.join(", ") : String(v);
          return `${label}: ${val}`;
        });
      return entries.length > 0 ? entries.join(" · ") : raw;
    }
  } catch {
    // Plain text specifications
  }
  return raw;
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

  async function handleUploadImage(file: File | undefined) {
    if (!file || !equipment) return;
    setImageBusy(true);
    setImageError("");
    try {
      const updated = await uploadMyProviderEquipmentImage(equipment.equipmentId, file);
      onUpdated?.(updated);
    } catch (err) {
      setImageError(errorMessage(err));
    } finally {
      setImageBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleDeleteImage() {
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

  const summaryItems: [string, string][] = [
    ["Space", `${spaceName ?? equipment.spaceId} (${equipment.spaceType})`],
    ["Equipment type", equipment.equipmentType],
    ["Category", equipment.category],
    ["Variant", equipment.variant || "—"],
    ["Quantity", String(equipment.quantityTotal)],
    ["Rental price", formatPrice(equipment.rentalPrice)],
    ["Condition", equipment.conditionStatus],
    ["Status", equipment.status],
  ];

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
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#777973]">
              Equipment details · {equipment.equipmentId.slice(0, 8)}
            </p>
            <h2 id="equipment-detail-title" className="mt-1 text-xl font-semibold text-[#20221f]">
              {equipment.name}
            </h2>
            <p className="mt-1 text-sm text-[#777973]">
              {equipment.category}
              {equipment.variant ? ` · ${equipment.variant}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close equipment details"
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#777973] transition-colors hover:bg-[#f0f0ec]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
          {/* Equipment image */}
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#e8e8e2] bg-[#fafaf8] p-3">
            {equipment.imageUrl ? (
              <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-md border border-[#e0e0da] bg-[#f0f0ec]">
                <ResolvedImage
                  src={equipment.imageUrl}
                  alt={equipment.name}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="text-xs text-[#777973]">
                {equipment.imageUrl ? "Equipment photo" : "No image uploaded yet (JPG, PNG, WebP up to 10 MB)."}
              </p>
              {imageError && (
                <p role="alert" className="mt-1 text-xs text-[#a34d42]">
                  {imageError}
                </p>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(event) => void handleUploadImage(event.target.files?.[0])}
              />
              <button
                type="button"
                disabled={imageBusy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#d8d8d1] bg-white px-3 text-xs font-semibold text-[#343630] hover:bg-[#f0f0ec] disabled:opacity-50"
              >
                <ImagePlus size={14} />
                {imageBusy ? "Uploading…" : equipment.imageUrl ? "Replace image" : "Upload image"}
              </button>
              {equipment.imageUrl && (
                <button
                  type="button"
                  disabled={imageBusy}
                  onClick={() => void handleDeleteImage()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#e6c3bd] bg-white px-3 text-xs font-semibold text-[#a34d42] hover:bg-[#fbefed] disabled:opacity-50"
                >
                  <Trash2 size={14} />
                  Remove
                </button>
              )}
            </div>
          </div>

          <dl className="grid gap-3 rounded-lg border border-[#eeeeea] bg-[#fcfcfa] p-4 text-sm sm:grid-cols-2">
            {summaryItems.map(([label, value]) => (
              <div key={label} className="space-y-0.5">
                <dt className="text-xs font-medium text-[#777973]">{label}</dt>
                <dd className="font-medium text-[#20221f]">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="space-y-3 text-sm">
            <div className="rounded-lg border border-[#eeeeea] p-3.5">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#777973]">
                Specifications
              </p>
              <p className="mt-1 text-[#343630]">
                {formatSpecifications(equipment.specificationsJson)}
              </p>
            </div>
            <div className="rounded-lg border border-[#eeeeea] p-3.5">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#777973]">
                Description
              </p>
              <p className="mt-1 whitespace-pre-line text-[#343630]">
                {equipment.description || "—"}
              </p>
            </div>
            {equipment.statusNote && (
              <div className="rounded-lg border border-[#eeeeea] p-3.5">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#777973]">
                  Status note
                </p>
                <p className="mt-1 text-[#343630]">{equipment.statusNote}</p>
              </div>
            )}
          </div>
        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t border-[#eeeeea] px-5 py-4 sm:px-6">
          {onManageAvailability && (
            <button
              type="button"
              onClick={() => onManageAvailability(equipment)}
              className="h-9 rounded-md border border-[#39724b] px-4 text-sm font-semibold text-[#39724b] hover:bg-[#e5f0e8]"
            >
              Availability
            </button>
          )}
          <button
            type="button"
            onClick={() => onEdit(equipment)}
            className="h-9 rounded-md border border-[#39724b] px-4 text-sm font-semibold text-[#39724b] hover:bg-[#f3f5ef]"
          >
            Edit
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
    </div>
  );
}
