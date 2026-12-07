"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ImagePlus, Trash2, X } from "lucide-react";
import { prepareImageForUpload } from "@/shared/utils/imageUpload";
import type {
  ProviderChemical,
  ProviderChemicalStatus,
  ProviderChemicalRequest,
} from "@/features/provider-chemical";
import type { ProviderSpace } from "@/features/provider-space";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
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
  keepOpen?: boolean;
};

const chemicalUnitOptions = ["L", "mL", "g", "kg", "bottle", "pack", "kit", "roll"];
const chemicalBrandSuggestions = [
  "Ilford",
  "Kodak",
  "Foma",
  "Adox",
  "CineStill",
  "Bellini",
  "Tetenal",
  "Fujifilm",
];
const chemicalPresets: Array<{
  label: string;
  name: string;
  chemicalType: string;
  brand: string;
  stockUnit: string;
  stockQuantity: string;
  minimumStock: string;
}> = [
  { label: "Ilford ID-11", name: "Ilford ID-11 Developer", chemicalType: "DEVELOPER", brand: "Ilford", stockUnit: "L", stockQuantity: "5", minimumStock: "1" },
  { label: "Kodak D-76", name: "Kodak D-76 Developer", chemicalType: "DEVELOPER", brand: "Kodak", stockUnit: "L", stockQuantity: "3.8", minimumStock: "1" },
  { label: "Kodak HC-110", name: "Kodak HC-110 Concentrate", chemicalType: "DEVELOPER", brand: "Kodak", stockUnit: "mL", stockQuantity: "1000", minimumStock: "250" },
  { label: "Ilford Ilfostop", name: "Ilford Ilfostop Stop Bath", chemicalType: "STOP_BATH", brand: "Ilford", stockUnit: "mL", stockQuantity: "500", minimumStock: "150" },
  { label: "Ilford Rapid Fixer", name: "Ilford Rapid Fixer", chemicalType: "FIXER", brand: "Ilford", stockUnit: "L", stockQuantity: "5", minimumStock: "1" },
  { label: "Photo-Flo 200", name: "Kodak Photo-Flo 200", chemicalType: "WETTING_AGENT", brand: "Kodak", stockUnit: "mL", stockQuantity: "473", minimumStock: "100" },
  { label: "CineStill Cs41", name: "CineStill Cs41 Color Kit", chemicalType: "DEVELOPER", brand: "CineStill", stockUnit: "kit", stockQuantity: "2", minimumStock: "1" },
  { label: "Adox Rodinal", name: "Adox Rodinal Developer", chemicalType: "DEVELOPER", brand: "Adox", stockUnit: "mL", stockQuantity: "500", minimumStock: "100" },
];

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
  notice?: string;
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
  notice,
  submitting,
  onChange,
  onClose,
  onSubmit,
}: Props) {
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [removeExistingImage, setRemoveExistingImage] = useState(false);
  const [imageError, setImageError] = useState("");
  const [formError, setFormError] = useState("");
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [initialValues] = useState<ChemicalFormValues>(() => ({ ...values }));
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const keepOpenOnSubmitRef = useRef(false);

  const hasUnsavedChanges = useMemo(
    () =>
      selectedImageFile !== null ||
      removeExistingImage ||
      values.darkroomId !== initialValues.darkroomId ||
      values.name !== initialValues.name ||
      values.chemicalType !== initialValues.chemicalType ||
      values.brand !== initialValues.brand ||
      values.stockQuantity !== initialValues.stockQuantity ||
      values.stockUnit !== initialValues.stockUnit ||
      values.minimumStock !== initialValues.minimumStock ||
      values.unitCost !== initialValues.unitCost ||
      values.unitSellingPrice !== initialValues.unitSellingPrice ||
      values.expiresOn !== initialValues.expiresOn ||
      values.status !== initialValues.status ||
      values.statusNote !== initialValues.statusNote,
    [values, initialValues, selectedImageFile, removeExistingImage],
  );

  const handleBackdropClose = () => {
    if (submitting) return;
    if (hasUnsavedChanges) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  };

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

  async function handleSelectImage(file: File | undefined) {
    if (!file) return;
    setImageError("");
    try {
      const prepared = await prepareImageForUpload(file);
      setSelectedImageFile(prepared);
      setRemoveExistingImage(false);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : "Could not process image.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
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
        keepOpen: !isEditMode && keepOpenOnSubmitRef.current,
      },
    );
  }

  return (
    <>
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/35 p-3 sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          handleBackdropClose();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="chemical-modal-title"
        className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl sm:max-h-[calc(100dvh-2rem)]"
        onMouseDown={(event) => event.stopPropagation()}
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

          {notice && (
            <p role="status" className="rounded-md border border-[#c6decb] bg-[#f1f7f2] px-3 py-2 text-sm text-[#2f603e] sm:col-span-2 lg:col-span-3">
              {notice}
            </p>
          )}
          {!chemical && (
            <div className="grid gap-1.5 rounded-lg border border-[#e8e8e2] bg-[#fafaf8] p-3 sm:col-span-2 lg:col-span-3">
              <span className="text-xs font-semibold text-[#555750]">
                Quick-fill common darkroom chemical (optional)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {chemicalPresets.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...values,
                        name: preset.name,
                        chemicalType: preset.chemicalType,
                        brand: preset.brand,
                        stockUnit: preset.stockUnit,
                        stockQuantity: preset.stockQuantity,
                        minimumStock: preset.minimumStock,
                      })
                    }
                    className="rounded-full border border-[#d8d8d1] bg-white px-2.5 py-1 text-xs font-medium text-[#343630] transition-colors hover:border-[#39724b] hover:bg-[#eef5f0] hover:text-[#2f603e]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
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
            <input list="chemical-brand-suggestions" maxLength={100} value={values.brand} onChange={(e) => set("brand", e.target.value)} placeholder="Select or type brand" className={fieldClassName} />
            <datalist id="chemical-brand-suggestions">
              {chemicalBrandSuggestions.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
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
            <select required value={values.stockUnit} onChange={(e) => set("stockUnit", e.target.value)} className={fieldClassName}>
              {!chemicalUnitOptions.includes(values.stockUnit) && values.stockUnit && (
                <option value={values.stockUnit}>{values.stockUnit}</option>
              )}
              {chemicalUnitOptions.map((unit) => (
                <option key={unit} value={unit}>{unit}</option>
              ))}
            </select>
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
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => void handleSelectImage(event.target.files?.[0])}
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
            {!chemical && (
              <button
                type="submit"
                disabled={submitting}
                onClick={() => { keepOpenOnSubmitRef.current = true; }}
                className="h-9 rounded-md border border-[#39724b] bg-white px-4 text-sm font-semibold text-[#39724b] hover:bg-[#eef5f0] disabled:opacity-60"
              >
                {submitting ? "Saving…" : "Save & add another"}
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              onClick={() => { keepOpenOnSubmitRef.current = false; }}
              className="h-9 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white hover:bg-[#2f603e] disabled:opacity-60"
            >
              {submitting ? "Saving…" : chemical ? "Save changes" : "Add chemical"}
            </button>
          </div>
        </form>
      </section>
    </div>
    {confirmDiscardOpen && (
      <ConfirmDeleteDialog
        title="Discard unsaved changes?"
        description="All entered information in this form will be lost if you close this modal."
        confirmLabel="Discard & close"
        cancelLabel="Continue editing"
        onCancel={() => setConfirmDiscardOpen(false)}
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          onClose();
        }}
      />
    )}
    </>
  );
}
