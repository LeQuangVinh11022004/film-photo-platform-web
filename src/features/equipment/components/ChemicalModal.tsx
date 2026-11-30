"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ImagePlus, Trash2, X } from "lucide-react";
import { validateChemicalImageFile } from "@/features/provider-chemical/api";
import type {
  ProviderChemical,
  ProviderChemicalStatus,
  ProviderChemicalRequest,
} from "@/features/provider-chemical";
import type { ProviderSpace } from "@/features/provider-space";
import { ResolvedImage } from "@/shared/components/ResolvedImage";
import {
  addError,
  dateError,
  isBlank,
  numberError,
  optionalText,
  requiredText,
  validationMessage,
} from "@/shared/utils/validation";

export type ChemicalModalImageOptions = {
  imageFile?: File | null;
  removeImage?: boolean;
};

const fieldClassName =
  "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

export type ChemicalFormValues = {
  darkroomId: string;
  name: string;
  chemicalType: string;
  brand: string;
  stockQuantity: string;
  stockUnit: string;
  minimumStock: string;
  unitCost: string;
  unitSellingPrice: string;
  expiresOn: string;
  status: ProviderChemicalStatus;
  statusNote: string;
};

type Props = {
  open: boolean;
  chemical: ProviderChemical | null;
  darkrooms: ProviderSpace[];
  values: ChemicalFormValues;
  error?: string;
  submitting: boolean;
  onChange: (values: ChemicalFormValues) => void;
  onClose: () => void;
  onSubmit: (
    payload: ProviderChemicalRequest,
    darkroomId: string,
    imageOptions?: ChemicalModalImageOptions,
  ) => void;
};

export function ChemicalModal({
  open,
  chemical,
  darkrooms,
  values,
  error,
  submitting,
  onChange,
  onClose,
  onSubmit,
}: Props) {
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [removeExistingImage, setRemoveExistingImage] = useState(false);
  const [imageError, setImageError] = useState("");
  const [formError, setFormError] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const previewUrl = useMemo(
    () => (selectedImageFile ? URL.createObjectURL(selectedImageFile) : null),
    [selectedImageFile],
  );

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!open) return null;

  const isEditMode = Boolean(chemical);
  const displayedImageUrl =
    previewUrl ??
    (isEditMode && !removeExistingImage ? chemical?.imageUrl ?? null : null);

  const set = <K extends keyof ChemicalFormValues,>(key: K, value: ChemicalFormValues[K]) =>
    onChange({ ...values, [key]: value });

  function handleSelectImage(file: File | undefined) {
    if (!file) return;
    const validationError = validateChemicalImageFile(file);
    if (validationError) {
      setImageError(validationError);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setImageError("");
    setSelectedImageFile(file);
    setRemoveExistingImage(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleRemoveImage() {
    setImageError("");
    if (selectedImageFile) {
      setSelectedImageFile(null);
      if (!isEditMode || !chemical?.imageUrl) {
        setRemoveExistingImage(false);
      }
    } else if (isEditMode && chemical?.imageUrl) {
      setRemoveExistingImage(true);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    const errors: Record<string, string> = {};
    if (!isEditMode) addError(errors, "darkroomId", requiredText(values.darkroomId, "Darkroom"));
    addError(errors, "name", requiredText(values.name, "Name", { min: 2, max: 200 }));
    addError(errors, "chemicalType", ["DEVELOPER", "STOP_BATH", "FIXER", "HYPO_CLEAR", "WETTING_AGENT", "TONER", "OTHER"].includes(values.chemicalType) ? "" : "Select a valid chemical type.");
    addError(errors, "stockQuantity", numberError(values.stockQuantity, "Stock quantity", { required: true, min: 0, max: 999999999.999 }));
    addError(errors, "stockUnit", requiredText(values.stockUnit, "Stock unit", { max: 30 }));
    addError(errors, "minimumStock", numberError(values.minimumStock, "Minimum stock", { required: true, min: 0, max: 999999999.999 }));
    addError(errors, "unitCost", numberError(values.unitCost, "Unit cost", { min: 0, max: 9999999999.99 }));
    addError(errors, "unitSellingPrice", numberError(values.unitSellingPrice, "Unit selling price", { required: true, min: 0.01, max: 9999999999.99 }));
    addError(errors, "status", ["ACTIVE", "INACTIVE"].includes(values.status) ? "" : "Select a valid status.");
    addError(errors, "brand", optionalText(values.brand, "Brand", 100));
    addError(errors, "expiresOn", dateError(values.expiresOn, "Expiry date"));
    addError(errors, "statusNote", optionalText(values.statusNote, "Status note", 1000));
    if (imageError) addError(errors, "image", imageError);

    const validationError = validationMessage(errors);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    onSubmit(
      {
        name: values.name.trim(),
        chemicalType: values.chemicalType.trim(),
        brand: values.brand.trim() || null,
        stockQuantity: Number(values.stockQuantity),
        stockUnit: values.stockUnit.trim(),
        minimumStock: Number(values.minimumStock),
        unitCost: isBlank(values.unitCost) ? null : Number(values.unitCost),
        unitSellingPrice: Number(values.unitSellingPrice),
        expiresOn: values.expiresOn.trim() || null,
        status: values.status,
        statusNote: values.statusNote.trim() || null,
      },
      values.darkroomId,
      {
        imageFile: selectedImageFile,
        removeImage: isEditMode && removeExistingImage && !selectedImageFile,
      },
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/35 p-3 sm:p-4"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="chemical-modal-title"
        className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl sm:max-h-[calc(100dvh-2rem)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#eeeeea] px-5 py-4 sm:px-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#777973]">
              Darkroom chemicals
            </p>
            <h2 id="chemical-modal-title" className="mt-1 text-xl font-semibold text-[#20221f]">
              {chemical ? "Edit chemical" : "Add darkroom chemical"}
            </h2>
            <p className="mt-1 text-sm text-[#777973]">
              {chemical
                ? "Update stock thresholds, pricing, and image for this chemical."
                : "Add a new chemical to your darkroom inventory."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#777973] transition-colors hover:bg-[#f0f0ec]"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="grid min-h-0 gap-3.5 overflow-y-auto px-5 py-4 sm:grid-cols-2 lg:grid-cols-3 sm:px-6">
          {error && (
            <p role="alert" className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339] sm:col-span-2 lg:col-span-3">
              {error}
            </p>
          )}
          {formError && (
            <p role="alert" className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339] sm:col-span-2 lg:col-span-3">
              {formError}
            </p>
          )}

          {!chemical && (
            <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
              Darkroom
              <select required value={values.darkroomId} onChange={(e) => set("darkroomId", e.target.value)} className={fieldClassName}>
                <option value="" disabled>Select darkroom</option>
                {darkrooms.map((room) => (
                  <option key={room.spaceId} value={room.spaceId}>{room.name}</option>
                ))}
              </select>
            </label>
          )}

          <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
            Name
            <input required maxLength={200} value={values.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Ilford ID-11 Developer" className={fieldClassName} />
          </label>

          <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
            Chemical type
            <select value={values.chemicalType} onChange={(e) => set("chemicalType", e.target.value)} className={fieldClassName}>
              {["DEVELOPER", "STOP_BATH", "FIXER", "HYPO_CLEAR", "WETTING_AGENT", "TONER", "OTHER"].map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </label>

          <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
            Brand (optional)
            <input maxLength={100} value={values.brand} onChange={(e) => set("brand", e.target.value)} placeholder="e.g. Ilford, Kodak" className={fieldClassName} />
          </label>

          <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
            Expires on (optional)
            <input type="date" value={values.expiresOn} onChange={(e) => set("expiresOn", e.target.value)} className={fieldClassName} />
          </label>

          <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
            Stock quantity
            <input type="number" required min={0} step="0.001" value={values.stockQuantity} onChange={(e) => set("stockQuantity", e.target.value)} className={fieldClassName} />
          </label>

          <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
            Stock unit
            <input required maxLength={30} value={values.stockUnit} onChange={(e) => set("stockUnit", e.target.value)} placeholder="e.g. L, mL, pack" className={fieldClassName} />
          </label>

          <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
            Minimum stock (low-stock threshold)
            <input type="number" required min={0} step="0.001" value={values.minimumStock} onChange={(e) => set("minimumStock", e.target.value)} className={fieldClassName} />
          </label>

          <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
            Unit cost (VND, optional)
            <input type="number" min={0} step="0.01" value={values.unitCost} onChange={(e) => set("unitCost", e.target.value)} className={fieldClassName} />
          </label>

          <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
            Unit selling price (VND)
            <input type="number" required min={0.01} max={9999999999.99} step="0.01" value={values.unitSellingPrice} onChange={(e) => set("unitSellingPrice", e.target.value)} className={fieldClassName} />
          </label>

          <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
            Status
            <select value={values.status} onChange={(e) => set("status", e.target.value as ProviderChemicalStatus)} className={fieldClassName}>
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
            </select>
          </label>

          <label className="grid gap-1.5 text-sm font-medium text-[#343630] sm:col-span-2 lg:col-span-3">
            Status note (optional)
            <input maxLength={1000} value={values.statusNote} onChange={(e) => set("statusNote", e.target.value)} placeholder="Optional note about stock or status" className={fieldClassName} />
          </label>

          <div className="grid gap-1.5 text-sm font-medium text-[#343630] sm:col-span-2 lg:col-span-3">
            <span>Chemical image (optional)</span>
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#e8e8e2] bg-[#fafaf8] p-3 font-normal">
              {displayedImageUrl ? (
                <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-md border border-[#e0e0da] bg-[#f0f0ec]">
                  <ResolvedImage
                    src={displayedImageUrl}
                    alt={values.name || chemical?.name || "Chemical preview"}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : null}
              <div className="min-w-0 flex-1">
                <p className="text-xs text-[#777973]">
                  {displayedImageUrl ? "Selected image ready to save." : "No image selected yet (JPG, PNG, WebP up to 10 MB)."}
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
                  onChange={(event) => handleSelectImage(event.target.files?.[0])}
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#d8d8d1] bg-white px-3 text-xs font-semibold text-[#343630] hover:bg-[#f0f0ec] disabled:opacity-50"
                >
                  <ImagePlus size={14} />
                  {displayedImageUrl ? "Replace image" : "Upload image"}
                </button>
                {displayedImageUrl && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleRemoveImage}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#e6c3bd] bg-white px-3 text-xs font-semibold text-[#a34d42] hover:bg-[#fbefed] disabled:opacity-50"
                  >
                    <Trash2 size={14} />
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#eeeeea] bg-[#fafaf8] px-5 py-3.5 sm:px-6">
            <button type="button" onClick={onClose} className="h-9 rounded-md border border-[#d8d8d1] px-4 text-sm font-medium text-[#555750] hover:bg-[#f5f5f1]">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="h-9 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white hover:bg-[#2f603e] disabled:opacity-60">
              {submitting ? "Saving…" : chemical ? "Save changes" : "Add chemical"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
