"use client";

import { useRef, useState } from "react";
import axios from "axios";
import { AlertTriangle, ImagePlus, Trash2, X } from "lucide-react";
import type { ProviderChemical } from "@/features/provider-chemical";
import {
  deleteMyProviderChemicalImage,
  uploadMyProviderChemicalImage,
} from "@/features/provider-chemical/api";
import {
  formatVndPrice,
  getChemicalStatusTone,
} from "@/features/provider-chemical/utils";
import { formatDisplayDate } from "@/shared/utils/scheduleTimezone";
import { ResolvedImage } from "@/shared/components/ResolvedImage";
import { Button, ModalActions } from "@/shared/components/Button";

type Props = {
  chemical: ProviderChemical | null;
  onClose: () => void;
  onEdit?: (chemical: ProviderChemical) => void;
  onAdjustStock: (chemical: ProviderChemical) => void;
  onUpdated?: (chemical: ProviderChemical) => void;
};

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
  onClose,
  onEdit,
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
      const updated = await uploadMyProviderChemicalImage(
        chemical.chemicalId,
        file,
      );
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/35 p-3 sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="chemical-detail-title"
        className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl sm:max-h-[calc(100dvh-2rem)]"
        onMouseDown={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#eeeeea] px-5 py-4 sm:px-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#64665f]">
              Chemical details ·{" "}
              <span
                className="font-mono normal-case"
                title={chemical.chemicalId}
              >
                #{chemical.chemicalId.slice(0, 8)}
              </span>
            </p>
            <h2
              id="chemical-detail-title"
              className="mt-1 text-xl font-semibold text-[#20221f]"
            >
              {chemical.name}
            </h2>
            <p className="mt-1 text-sm text-[#64665f]">
              {chemical.chemicalType}
              {chemical.brand ? ` · ${chemical.brand}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chemical details"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] transition-colors hover:bg-[#f0f0ec]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
          {/* 1. Chemical image */}
          <section className="flex flex-wrap items-center gap-3 rounded-lg border border-[#e8e8e2] bg-[#fafaf8] p-3.5">
            {chemical.imageUrl ? (
              <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-md border border-[#e0e0da] bg-[#f0f0ec]">
                <ResolvedImage
                  src={chemical.imageUrl}
                  alt={chemical.name}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                Chemical photo
              </p>
              <p className="mt-0.5 text-xs text-[#64665f]">
                {chemical.imageUrl
                  ? "JPG, PNG, or WebP up to 10 MB."
                  : "No image uploaded yet (JPG, PNG, WebP up to 10 MB)."}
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
                accept="image/*"
                className="hidden"
                onChange={(event) =>
                  void handleUploadImage(event.target.files?.[0])
                }
              />
              <button
                type="button"
                disabled={imageBusy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#d8d8d1] bg-white px-3 text-xs font-semibold text-[#343630] hover:bg-[#f0f0ec] disabled:opacity-50"
              >
                <ImagePlus size={14} />
                {imageBusy
                  ? "Uploading…"
                  : chemical.imageUrl
                    ? "Replace image"
                    : "Upload image"}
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
          </section>

          {/* 2. Overview — 1 field per row */}
          <section>
            <h3 className="mb-2 text-sm font-semibold text-[#343630]">
              Overview
            </h3>
            <dl className="divide-y divide-[#eeeeea] rounded-lg border border-[#eeeeea] bg-[#fcfcfa]">
              <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                  Chemical type
                </dt>
                <dd className="min-w-0 flex-1 text-sm font-medium text-[#20221f]">
                  {chemical.chemicalType}
                </dd>
              </div>

              <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                  Brand
                </dt>
                <dd className="min-w-0 flex-1 text-sm font-medium text-[#20221f]">
                  {chemical.brand || "—"}
                </dd>
              </div>

              <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                  Stock quantity
                </dt>
                <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm font-semibold text-[#20221f]">
                  <span>
                    {chemical.stockQuantity} {chemical.stockUnit}
                  </span>
                  {chemical.isLowStock && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#f5e4e1] px-2 py-0.5 text-[11px] font-semibold text-[#a34d42]">
                      <AlertTriangle size={12} /> Low stock
                    </span>
                  )}
                </dd>
              </div>

              <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                  Minimum stock
                </dt>
                <dd className="min-w-0 flex-1 text-sm font-medium text-[#20221f]">
                  {chemical.minimumStock} {chemical.stockUnit}
                </dd>
              </div>

              <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                  Unit cost
                </dt>
                <dd className="min-w-0 flex-1 text-sm font-medium text-[#20221f]">
                  {formatVndPrice(chemical.unitCost)}
                </dd>
              </div>

              <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                  Unit selling price
                </dt>
                <dd className="min-w-0 flex-1 text-sm font-semibold text-[#20221f]">
                  {formatVndPrice(chemical.unitSellingPrice)}
                </dd>
              </div>

              <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                  Expires on
                </dt>
                <dd className="min-w-0 flex-1 text-sm font-medium text-[#20221f]">
                  {chemical.expiresOn
                    ? formatDisplayDate(chemical.expiresOn)
                    : "—"}
                </dd>
              </div>

              <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                  Status
                </dt>
                <dd className="min-w-0 flex-1">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${getChemicalStatusTone(chemical.status)}`}
                  >
                    {chemical.status}
                  </span>
                </dd>
              </div>

              {chemical.statusNote && (
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44 sm:pt-0.5">
                    Status note
                  </dt>
                  <dd className="min-w-0 flex-1 whitespace-pre-wrap text-sm text-[#343630]">
                    {chemical.statusNote}
                  </dd>
                </div>
              )}
            </dl>
          </section>
        </div>

        <ModalActions className="px-5 py-4 sm:px-6">
          <Button
            type="button"
            variant="outlinePrimary"
            onClick={() => onAdjustStock(chemical)}
          >
            Adjust stock
          </Button>
          {onEdit && (
            <Button
              type="button"
              variant="outlinePrimary"
              onClick={() => onEdit(chemical)}
            >
              Edit
            </Button>
          )}
          <Button type="button" variant="dark" onClick={onClose}>
            Close
          </Button>
        </ModalActions>
      </section>
    </div>
  );
}
