"use client";

import { useRef, useState } from "react";
import axios from "axios";
import { ImagePlus, Trash2, X } from "lucide-react";
import type { ProviderChemical } from "@/features/provider-chemical";
import {
  deleteMyProviderChemicalImage,
  uploadMyProviderChemicalImage,
} from "@/features/provider-chemical/api";

type Props = {
  chemical: ProviderChemical | null;
  darkroomName?: string;
  onClose: () => void;
  onAdjustStock: (chemical: ProviderChemical) => void;
  onUpdated?: (chemical: ProviderChemical) => void;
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

export function ChemicalDetailsModal({
  chemical,
  darkroomName,
  onClose,
  onAdjustStock,
  onUpdated,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState("");

  if (!chemical) return null;

  async function handleUploadImage(file: File | undefined) {
    if (!file || !chemical) return;
    setImageBusy(true);
    setImageError("");
    try {
      const updated = await uploadMyProviderChemicalImage(chemical.chemicalId, file);
      onUpdated?.(updated);
    } catch (err) {
      setImageError(errorMessage(err));
    } finally {
      setImageBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleDeleteImage() {
    if (!chemical) return;
    setImageBusy(true);
    setImageError("");
    try {
      await deleteMyProviderChemicalImage(chemical.chemicalId);
      onUpdated?.({ ...chemical, imageUrl: null });
    } catch (err) {
      setImageError(errorMessage(err));
    } finally {
      setImageBusy(false);
    }
  }

  const rows: [string, string][] = [
    ["Darkroom", darkroomName ?? chemical.darkroomId],
    ["Chemical type", chemical.chemicalType],
    ["Brand", chemical.brand || "—"],
    ["Stock quantity", `${chemical.stockQuantity} ${chemical.stockUnit}`],
    ["Minimum stock", `${chemical.minimumStock} ${chemical.stockUnit}`],
    ["Low-stock alert", chemical.isLowStock ? "YES (Low stock)" : "No"],
    ["Unit cost", formatPrice(chemical.unitCost)],
    ["Unit selling price", formatPrice(chemical.unitSellingPrice)],
    ["Expires on", chemical.expiresOn || "—"],
    ["Status", chemical.status],
    ["Status note", chemical.statusNote || "—"],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/35 p-4"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="chemical-detail-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-[#e0e0da] bg-white p-6 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#777973]">
              {chemical.chemicalId}
            </p>
            <h2 id="chemical-detail-title" className="mt-1 text-xl font-semibold text-[#20221f]">
              {chemical.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chemical details"
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#777973] hover:bg-[#f0f0ec]"
          >
            <X size={18} />
          </button>
        </div>

        {/* Chemical image */}
        <div className="mt-4 rounded-lg border border-[#e8e8e2] bg-[#fafaf8] p-3">
          {chemical.imageUrl ? (
            <div className="relative aspect-16/9 w-full overflow-hidden rounded-md bg-[#f0f0ec]">
              <img
                src={chemical.imageUrl}
                alt={chemical.name}
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <p className="text-xs text-[#777973]">No image uploaded yet (JPG, PNG, WebP up to 10 MB).</p>
          )}
          {imageError && (
            <p role="alert" className="mt-2 text-xs text-[#a34d42]">
              {imageError}
            </p>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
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
              {imageBusy ? "Uploading…" : chemical.imageUrl ? "Replace image" : "Upload image"}
            </button>
            {chemical.imageUrl && (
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

        <dl className="mt-4 divide-y divide-[#eeeeea] text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#777973]">{label}</dt>
              <dd className="max-w-[65%] text-right font-medium text-[#343630]">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-5 flex justify-end gap-2 border-t border-[#eeeeea] pt-4">
          <button
            type="button"
            onClick={() => onAdjustStock(chemical)}
            className="h-9 rounded-md border border-[#39724b] px-3 text-sm font-semibold text-[#39724b] hover:bg-[#f3f5ef]"
          >
            Adjust stock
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
