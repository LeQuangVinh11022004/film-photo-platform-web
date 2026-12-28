"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AlertCircle, ImagePlus, Trash2, X } from "lucide-react";
import { prepareImageForUpload } from "@/shared/utils/imageUpload";
import type {
  ProviderChemical,
  ProviderChemicalRequest,
  ProviderChemicalStatus,
} from "@/features/provider-chemical";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { Button, ModalFooter } from "@/shared/components/Button";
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

const CHEMICAL_TYPES = [
  "DEVELOPER",
  "STOP_BATH",
  "FIXER",
  "HYPO_CLEAR",
  "WETTING_AGENT",
  "TONER",
  "OTHER",
] as const;

const CHEMICAL_UNIT_OPTIONS = [
  "L",
  "mL",
  "g",
  "kg",
  "bottle",
  "pack",
  "kit",
  "roll",
];

const CHEMICAL_BRAND_SUGGESTIONS = [
  "Ilford",
  "Kodak",
  "Foma",
  "Adox",
  "CineStill",
  "Bellini",
  "Tetenal",
  "Fujifilm",
];

const CHEMICAL_PRESETS: Array<{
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
  "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none transition-colors focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

const fieldErrorClassName =
  "border-[#c97a70] focus:border-[#a34d42] focus:ring-[#a34d42]/15";

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="mt-1 flex items-start gap-1.5 text-xs text-[#9c4339]"
    >
      <AlertCircle size={13} className="mt-0.5 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

export type ChemicalFormValues = {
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
  values: ChemicalFormValues;
  error?: string;
  notice?: string;
  submitting: boolean;
  onChange: (values: ChemicalFormValues) => void;
  onClose: () => void;
  onSubmit: (
    payload: ProviderChemicalRequest,
    imageOptions?: ChemicalModalImageOptions,
  ) => void;
};

export function ChemicalModal({
  open,
  chemical,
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
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [initialValues] = useState<ChemicalFormValues>(() => ({ ...values }));
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const keepOpenOnSubmitRef = useRef(false);

  const hasUnsavedChanges = useMemo(
    () =>
      selectedImageFile !== null ||
      removeExistingImage ||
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

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const set = <K extends keyof ChemicalFormValues,>(
    key: K,
    value: ChemicalFormValues[K],
  ) => {
    onChange({ ...values, [key]: value });
    clearFieldError(key);
  };

  const handleBackdropClose = () => {
    if (submitting) return;
    if (hasUnsavedChanges) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  };

  async function handleSelectImage(file: File | undefined) {
    if (!file) return;
    setImageError("");
    try {
      const prepared = await prepareImageForUpload(file);
      setSelectedImageFile(prepared);
      setRemoveExistingImage(false);
    } catch (err) {
      setImageError(
        err instanceof Error ? err.message : "Could not process image.",
      );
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
    addError(errors, "name", requiredText(values.name, "Name", { min: 2, max: 200 }));
    addError(
      errors,
      "chemicalType",
      CHEMICAL_TYPES.includes(values.chemicalType as (typeof CHEMICAL_TYPES)[number])
        ? ""
        : "Select a valid chemical type.",
    );
    addError(
      errors,
      "stockQuantity",
      numberError(values.stockQuantity, "Stock quantity", {
        required: true,
        min: 0,
        max: 999999999.999,
      }),
    );
    addError(
      errors,
      "stockUnit",
      requiredText(values.stockUnit, "Stock unit", { max: 30 }),
    );
    addError(
      errors,
      "minimumStock",
      numberError(values.minimumStock, "Minimum stock", {
        required: true,
        min: 0,
        max: 999999999.999,
      }),
    );
    addError(
      errors,
      "unitCost",
      numberError(values.unitCost, "Unit cost", { min: 0, max: 9999999999.99 }),
    );
    addError(
      errors,
      "unitSellingPrice",
      numberError(values.unitSellingPrice, "Unit selling price", {
        required: true,
        min: 0.01,
        max: 9999999999.99,
      }),
    );
    addError(
      errors,
      "status",
      ["ACTIVE", "INACTIVE"].includes(values.status)
        ? ""
        : "Select a valid status.",
    );
    addError(errors, "brand", optionalText(values.brand, "Brand", 100));
    const parsedStock = Number(values.stockQuantity);
    const existingStock = chemical?.stockQuantity ?? 0;
    const requiresUnexpiredDate =
      Number.isFinite(parsedStock) &&
      (chemical ? parsedStock > existingStock : parsedStock > 0);
    const todayUtc = new Date().toISOString().slice(0, 10);
    if (requiresUnexpiredDate && !values.expiresOn.trim()) {
      addError(
        errors,
        "expiresOn",
        "An unexpired expiry date is required when adding opening or additional stock.",
      );
    } else if (
      requiresUnexpiredDate &&
      values.expiresOn.trim() < todayUtc
    ) {
      addError(
        errors,
        "expiresOn",
        "Expiry date cannot be in the past when adding stock.",
      );
    } else {
      addError(errors, "expiresOn", dateError(values.expiresOn, "Expiry date"));
    }
    addError(
      errors,
      "statusNote",
      optionalText(values.statusNote, "Status note", 1000),
    );
    if (imageError) addError(errors, "image", imageError);

    const validationError = validationMessage(errors);
    if (validationError) {
      setFieldErrors(errors);
      setFormError(validationError);
      return;
    }

    setFieldErrors({});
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
          className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl sm:max-h-[calc(100dvh-2rem)]"
          onMouseDown={(event) => event.stopPropagation()}
        >
          {/* Header */}
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#eeeeea] px-5 py-4 sm:px-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#64665f]">
                Darkroom chemicals
              </p>
              <h2
                id="chemical-modal-title"
                className="mt-1 text-xl font-semibold text-[#20221f]"
              >
                {chemical ? "Edit chemical" : "Add darkroom chemical"}
              </h2>
              <p className="mt-1 text-sm text-[#64665f]">
                {chemical
                  ? "Update stock thresholds, pricing, status, and image for this chemical."
                  : "Add a new chemical to your inventory."}
              </p>
            </div>
            <button
              type="button"
              onClick={handleBackdropClose}
              aria-label="Close"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] transition-colors hover:bg-[#f0f0ec]"
            >
              <X size={18} />
            </button>
          </div>

          <form
            noValidate
            onSubmit={handleSubmit}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6">
              {error && (
                <p
                  role="alert"
                  className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339]"
                >
                  {error}
                </p>
              )}
              {formError && (
                <p
                  role="alert"
                  className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339]"
                >
                  {formError}
                </p>
              )}
              {notice && (
                <p
                  role="status"
                  className="rounded-md border border-[#c6decb] bg-[#f1f7f2] px-3 py-2 text-sm text-[#2f603e]"
                >
                  {notice}
                </p>
              )}

              {!chemical && (
                <div className="grid gap-2 rounded-lg border border-[#e8e8e2] bg-[#fafaf8] p-3">
                  <span className="text-xs font-semibold text-[#555750]">
                    Quick-fill common darkroom chemical (optional)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {CHEMICAL_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          const defaultFutureExpiry = new Date(
                            Date.now() + 180 * 86_400_000,
                          )
                            .toISOString()
                            .slice(0, 10);
                          onChange({
                            ...values,
                            name: preset.name,
                            chemicalType: preset.chemicalType,
                            brand: preset.brand,
                            stockUnit: preset.stockUnit,
                            stockQuantity: preset.stockQuantity,
                            minimumStock: preset.minimumStock,
                            expiresOn: values.expiresOn || defaultFutureExpiry,
                          });
                          setFieldErrors({});
                        }}
                        className="rounded-full border border-[#d8d8d1] bg-white px-2.5 py-1 text-xs font-medium text-[#343630] transition-colors hover:border-[#39724b] hover:bg-[#eef5f0] hover:text-[#2f603e]"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Section 1: Basic Info */}
              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                  Basic information
                </h3>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="grid gap-1.5 sm:col-span-2">
                    <label
                      htmlFor="chemical-name"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Name <span className="text-[#a34d42]">*</span>
                    </label>
                    <input
                      id="chemical-name"
                      maxLength={200}
                      value={values.name}
                      onChange={(e) => set("name", e.target.value)}
                      placeholder="e.g. Ilford ID-11 Developer"
                      className={`${fieldClassName} ${fieldErrors.name ? fieldErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.name} />
                  </div>

                  <div className="grid gap-1.5">
                    <label
                      htmlFor="chemical-type"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Chemical type <span className="text-[#a34d42]">*</span>
                    </label>
                    <select
                      id="chemical-type"
                      value={values.chemicalType}
                      onChange={(e) => set("chemicalType", e.target.value)}
                      className={`${fieldClassName} ${fieldErrors.chemicalType ? fieldErrorClassName : ""}`}
                    >
                      {CHEMICAL_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                    <FieldError message={fieldErrors.chemicalType} />
                  </div>

                  <div className="grid gap-1.5">
                    <label
                      htmlFor="chemical-brand"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Brand{" "}
                      <span className="font-normal text-[#64665f]">
                        (optional)
                      </span>
                    </label>
                    <input
                      id="chemical-brand"
                      list="chemical-brand-suggestions"
                      maxLength={100}
                      value={values.brand}
                      onChange={(e) => set("brand", e.target.value)}
                      placeholder="Select or type brand"
                      className={`${fieldClassName} ${fieldErrors.brand ? fieldErrorClassName : ""}`}
                    />
                    <datalist id="chemical-brand-suggestions">
                      {CHEMICAL_BRAND_SUGGESTIONS.map((b) => (
                        <option key={b} value={b} />
                      ))}
                    </datalist>
                    <FieldError message={fieldErrors.brand} />
                  </div>

                  <div className="grid gap-1.5">
                    <label
                      htmlFor="chemical-expires-on"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Expires on{" "}
                      {Number(values.stockQuantity) > (chemical?.stockQuantity ?? 0) ? (
                        <span className="text-[#a34d42]">*</span>
                      ) : (
                        <span className="font-normal text-[#64665f]">
                          (optional if stock is 0)
                        </span>
                      )}
                    </label>
                    <input
                      id="chemical-expires-on"
                      type="date"
                      value={values.expiresOn}
                      onChange={(e) => set("expiresOn", e.target.value)}
                      className={`${fieldClassName} ${fieldErrors.expiresOn ? fieldErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.expiresOn} />
                  </div>

                  <div className="grid gap-1.5">
                    <label
                      htmlFor="chemical-status"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Status <span className="text-[#a34d42]">*</span>
                    </label>
                    <select
                      id="chemical-status"
                      value={values.status}
                      onChange={(e) =>
                        set("status", e.target.value as ProviderChemicalStatus)
                      }
                      className={`${fieldClassName} ${fieldErrors.status ? fieldErrorClassName : ""}`}
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="INACTIVE">INACTIVE</option>
                    </select>
                    <FieldError message={fieldErrors.status} />
                  </div>
                </div>
              </section>

              {/* Section 2: Stock & Pricing */}
              <section className="space-y-3 border-t border-[#eeeeea] pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                  Stock & pricing
                </h3>
                <div className="grid gap-3.5 sm:grid-cols-3">
                  <div className="grid gap-1.5">
                    <label
                      htmlFor="chemical-stock-quantity"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Stock quantity <span className="text-[#a34d42]">*</span>
                    </label>
                    <input
                      id="chemical-stock-quantity"
                      type="number"
                      min={0}
                      step="0.001"
                      value={values.stockQuantity}
                      onChange={(e) => set("stockQuantity", e.target.value)}
                      className={`${fieldClassName} ${fieldErrors.stockQuantity ? fieldErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.stockQuantity} />
                  </div>

                  <div className="grid gap-1.5">
                    <label
                      htmlFor="chemical-stock-unit"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Stock unit <span className="text-[#a34d42]">*</span>
                    </label>
                    <select
                      id="chemical-stock-unit"
                      value={values.stockUnit}
                      onChange={(e) => set("stockUnit", e.target.value)}
                      className={`${fieldClassName} ${fieldErrors.stockUnit ? fieldErrorClassName : ""}`}
                    >
                      {!CHEMICAL_UNIT_OPTIONS.includes(values.stockUnit) &&
                        values.stockUnit && (
                          <option value={values.stockUnit}>
                            {values.stockUnit}
                          </option>
                        )}
                      {CHEMICAL_UNIT_OPTIONS.map((unit) => (
                        <option key={unit} value={unit}>
                          {unit}
                        </option>
                      ))}
                    </select>
                    <FieldError message={fieldErrors.stockUnit} />
                  </div>

                  <div className="grid gap-1.5">
                    <label
                      htmlFor="chemical-min-stock"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Minimum stock <span className="text-[#a34d42]">*</span>
                    </label>
                    <input
                      id="chemical-min-stock"
                      type="number"
                      min={0}
                      step="0.001"
                      value={values.minimumStock}
                      onChange={(e) => set("minimumStock", e.target.value)}
                      className={`${fieldClassName} ${fieldErrors.minimumStock ? fieldErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.minimumStock} />
                  </div>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <label
                      htmlFor="chemical-unit-cost"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Unit cost{" "}
                      <span className="font-normal text-[#64665f]">
                        (VND, optional)
                      </span>
                    </label>
                    <input
                      id="chemical-unit-cost"
                      type="number"
                      min={0}
                      step="0.01"
                      value={values.unitCost}
                      onChange={(e) => set("unitCost", e.target.value)}
                      placeholder="e.g. 120000"
                      className={`${fieldClassName} ${fieldErrors.unitCost ? fieldErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.unitCost} />
                  </div>

                  <div className="grid gap-1.5">
                    <label
                      htmlFor="chemical-unit-selling-price"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Unit selling price (VND){" "}
                      <span className="text-[#a34d42]">*</span>
                    </label>
                    <input
                      id="chemical-unit-selling-price"
                      type="number"
                      min={0.01}
                      max={9999999999.99}
                      step="0.01"
                      value={values.unitSellingPrice}
                      onChange={(e) => set("unitSellingPrice", e.target.value)}
                      placeholder="e.g. 180000"
                      className={`${fieldClassName} ${fieldErrors.unitSellingPrice ? fieldErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.unitSellingPrice} />
                  </div>
                </div>

                <div className="grid gap-1.5">
                  <label
                    htmlFor="chemical-status-note"
                    className="text-sm font-medium text-[#343630]"
                  >
                    Status note{" "}
                    <span className="font-normal text-[#64665f]">
                      (optional)
                    </span>
                  </label>
                  <input
                    id="chemical-status-note"
                    maxLength={1000}
                    value={values.statusNote}
                    onChange={(e) => set("statusNote", e.target.value)}
                    placeholder="Optional note about stock or status"
                    className={`${fieldClassName} ${fieldErrors.statusNote ? fieldErrorClassName : ""}`}
                  />
                  <FieldError message={fieldErrors.statusNote} />
                </div>
              </section>

              {/* Section 3: Image */}
              <section className="space-y-2 border-t border-[#eeeeea] pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                  Chemical image{" "}
                  <span className="font-normal normal-case text-[#777973]">
                    (optional)
                  </span>
                </h3>
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#e8e8e2] bg-[#fafaf8] p-3">
                  {displayedImageUrl ? (
                    <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-md border border-[#e0e0da] bg-[#f0f0ec]">
                      <ResolvedImage
                        src={displayedImageUrl}
                        alt={values.name || chemical?.name || "Chemical preview"}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[#64665f]">
                      {displayedImageUrl
                        ? "Selected image ready to save."
                        : "No image selected yet (JPG, PNG, WebP up to 10 MB)."}
                    </p>
                    <FieldError message={imageError || fieldErrors.image} />
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(event) =>
                        void handleSelectImage(event.target.files?.[0])
                      }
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
              </section>
            </div>

            <ModalFooter className="sm:px-6">
              <Button
                type="button"
                variant="secondary"
                onClick={handleBackdropClose}
              >
                Cancel
              </Button>
              {!chemical && (
                <Button
                  type="submit"
                  variant="outlinePrimary"
                  disabled={submitting}
                  onClick={() => {
                    keepOpenOnSubmitRef.current = true;
                  }}
                >
                  {submitting ? "Saving…" : "Save & add another"}
                </Button>
              )}
              <Button
                type="submit"
                variant="primary"
                disabled={submitting}
                onClick={() => {
                  keepOpenOnSubmitRef.current = false;
                }}
              >
                {submitting
                  ? "Saving…"
                  : chemical
                    ? "Save changes"
                    : "Add chemical"}
              </Button>
            </ModalFooter>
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
