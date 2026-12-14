"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AlertCircle, Check, ImagePlus, Plus, Trash2, X } from "lucide-react";
import { prepareImageForUpload } from "@/shared/utils/imageUpload";
import type {
  ProviderEquipment,
  ProviderEquipmentConditionStatus,
  ProviderEquipmentCreateRequest,
  ProviderEquipmentStatus,
  ProviderEquipmentUpdateRequest,
} from "@/features/provider-equipment";
import { EQUIPMENT_CATEGORIES } from "@/features/provider-equipment/utils";
import type { ProviderSpace } from "@/features/provider-space";
import { Button, ModalFooter } from "@/shared/components/Button";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { ResolvedImage } from "@/shared/components/ResolvedImage";
import {
  addError,
  jsonObjectError,
  numberError,
  optionalText,
  requiredText,
  validationMessage,
} from "@/shared/utils/validation";

export type EquipmentModalImageOptions = {
  newImageFiles?: File[];
  removedImageIds?: string[];
  removeLegacyImage?: boolean;
};

export type EquipmentUnitDraft = {
  id: string;
  serial_number: string;
  status_note: string;
};

type EquipmentModalStep = 1 | 2 | 3;

type EquipmentModalProps = {
  open: boolean;
  mode: "create" | "edit";
  spaces?: ProviderSpace[];
  equipment?: ProviderEquipment | null;
  error?: string;
  submitting?: boolean;
  onClose: () => void;
  onCreate?: (
    items: ProviderEquipmentCreateRequest[],
    imageOptions?: EquipmentModalImageOptions,
  ) => void;
  onUpdate?: (
    data: ProviderEquipmentUpdateRequest,
    imageOptions?: EquipmentModalImageOptions,
  ) => void;
};

const EQUIPMENT_TYPES = ["STUDIO", "DARKROOM"] as const;
const STATUS_OPTIONS: ProviderEquipmentStatus[] = ["ACTIVE", "INACTIVE"];
const CONDITION_OPTIONS: ProviderEquipmentConditionStatus[] = [
  "GOOD",
  "NEEDS_REPAIR",
  "DAMAGED",
  "UNDER_MAINTENANCE",
];

const MODAL_STEPS: {
  step: EquipmentModalStep;
  title: string;
  subtitle: string;
}[] = [
  { step: 1, title: "Basic info", subtitle: "Space, name & specs" },
  { step: 2, title: "Photos", subtitle: "Multiple equipment images" },
  { step: 3, title: "Serial & status", subtitle: "Serial number & notes" },
];

const inputClassName =
  "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none transition-colors focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

const inputErrorClassName =
  "border-[#c97a70] focus:border-[#a34d42] focus:ring-[#a34d42]/15";

const textareaClassName =
  "min-h-20 w-full resize-y rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm text-[#343630] outline-none transition-colors focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

type SpecRow = { id: string; key: string; value: string };

const quickSpecKeys = [
  "Mount",
  "Format",
  "Focal length",
  "Max aperture",
  "Power",
  "Weight",
  "Accessories",
];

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

function parseInitialSpecs(raw: string | null | undefined): SpecRow[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return Object.entries(parsed as Record<string, unknown>).map(
        ([k, v], idx) => ({
          id: `spec-${idx}-${k}`,
          key: k,
          value: Array.isArray(v) ? v.join(", ") : v == null ? "" : String(v),
        }),
      );
    }
  } catch {
    // Fallback for plain text
  }
  return [{ id: "spec-0-notes", key: "Notes", value: raw.trim() }];
}

function serializeSpecs(rows: SpecRow[]): string | null {
  const obj: Record<string, string> = {};
  for (const row of rows) {
    const k = row.key.trim();
    const v = row.value.trim();
    if (k && v) obj[k] = v;
  }
  return Object.keys(obj).length > 0 ? JSON.stringify(obj) : null;
}

function createEmptyUnit(index: number): EquipmentUnitDraft {
  return {
    id: `unit-${Date.now()}-${index}`,
    serial_number: "",
    status_note: "",
  };
}

function normalizeStatus(value?: string): ProviderEquipmentStatus {
  return value?.toUpperCase() === "INACTIVE" ? "INACTIVE" : "ACTIVE";
}

function normalizeCondition(value?: string): ProviderEquipmentConditionStatus {
  const upper = value?.toUpperCase();
  if (
    upper === "GOOD" ||
    upper === "NEEDS_REPAIR" ||
    upper === "DAMAGED" ||
    upper === "UNDER_MAINTENANCE"
  ) {
    return upper;
  }
  return "GOOD";
}

export function EquipmentModal({
  open,
  mode,
  spaces = [],
  equipment,
  error,
  submitting = false,
  onClose,
  onCreate,
  onUpdate,
}: EquipmentModalProps) {
  const isEditMode = mode === "edit";
  const defaultSpace = spaces[0];

  const [step, setStep] = useState<EquipmentModalStep>(1);

  // Step 1: Basic info
  const [spaceId, setSpaceId] = useState(
    equipment?.spaceId ?? defaultSpace?.spaceId ?? "",
  );
  const [equipmentType, setEquipmentType] = useState(
    equipment?.equipmentType ?? defaultSpace?.type ?? "STUDIO",
  );
  const [name, setName] = useState(equipment?.name ?? "");
  const [category, setCategory] = useState(equipment?.category ?? "Camera");
  const [variant, setVariant] = useState(equipment?.variant ?? "");
  const [rentalPrice, setRentalPrice] = useState(
    equipment?.rentalPrice != null ? String(equipment.rentalPrice) : "",
  );
  const [description, setDescription] = useState(equipment?.description ?? "");
  const [status, setStatus] = useState<ProviderEquipmentStatus>(
    normalizeStatus(equipment?.status),
  );
  const [conditionStatus, setConditionStatus] =
    useState<ProviderEquipmentConditionStatus>(
      normalizeCondition(equipment?.conditionStatus),
    );
  const [specRows, setSpecRows] = useState<SpecRow[]>(() =>
    parseInitialSpecs(equipment?.specificationsJson),
  );

  // Step 2: Multiple images
  const [newImageFiles, setNewImageFiles] = useState<File[]>([]);
  const [removedImageIds, setRemovedImageIds] = useState<string[]>([]);
  const [removeLegacyImage, setRemoveLegacyImage] = useState(false);
  const [imageError, setImageError] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Step 3: Equipment unit(s)
  const [units, setUnits] = useState<EquipmentUnitDraft[]>(() =>
    isEditMode
      ? [
          {
            id: "unit-edit-0",
            serial_number: equipment?.serialNumber ?? "",
            status_note: equipment?.statusNote ?? "",
          },
        ]
      : [createEmptyUnit(0)],
  );

  // Validation & modal state
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const [initialSnapshot] = useState(() => ({
    spaceId: equipment?.spaceId ?? defaultSpace?.spaceId ?? "",
    equipmentType: equipment?.equipmentType ?? defaultSpace?.type ?? "STUDIO",
    name: equipment?.name ?? "",
    category: equipment?.category ?? "Camera",
    variant: equipment?.variant ?? "",
    description: equipment?.description ?? "",
    status: normalizeStatus(equipment?.status),
    conditionStatus: normalizeCondition(equipment?.conditionStatus),
    serialNumber: equipment?.serialNumber ?? "",
    statusNote: equipment?.statusNote ?? "",
    specsSignature: JSON.stringify(
      parseInitialSpecs(equipment?.specificationsJson).map(({ key, value }) => ({
        key,
        value,
      })),
    ),
    rentalPrice:
      equipment?.rentalPrice != null ? String(equipment.rentalPrice) : "",
  }));

  const hasUnsavedChanges = useMemo(() => {
    const currentSpecsSignature = JSON.stringify(
      specRows.map(({ key, value }) => ({ key, value })),
    );
    const unitsChanged = isEditMode
      ? (units[0]?.serial_number ?? "") !== initialSnapshot.serialNumber ||
        (units[0]?.status_note ?? "") !== initialSnapshot.statusNote
      : units.length > 1 ||
        units.some(
          (u) => u.serial_number.trim() !== "" || u.status_note.trim() !== "",
        );
    return (
      spaceId !== initialSnapshot.spaceId ||
      equipmentType !== initialSnapshot.equipmentType ||
      name !== initialSnapshot.name ||
      category !== initialSnapshot.category ||
      variant !== initialSnapshot.variant ||
      description !== initialSnapshot.description ||
      status !== initialSnapshot.status ||
      conditionStatus !== initialSnapshot.conditionStatus ||
      currentSpecsSignature !== initialSnapshot.specsSignature ||
      rentalPrice !== initialSnapshot.rentalPrice ||
      newImageFiles.length > 0 ||
      removedImageIds.length > 0 ||
      removeLegacyImage ||
      unitsChanged
    );
  }, [
    isEditMode,
    spaceId,
    equipmentType,
    name,
    category,
    variant,
    description,
    status,
    conditionStatus,
    specRows,
    rentalPrice,
    newImageFiles,
    removedImageIds,
    removeLegacyImage,
    units,
    initialSnapshot,
  ]);

  const newPreviewUrls = useMemo(
    () => newImageFiles.map((file) => URL.createObjectURL(file)),
    [newImageFiles],
  );

  useEffect(() => {
    return () => {
      for (const url of newPreviewUrls) URL.revokeObjectURL(url);
    };
  }, [newPreviewUrls]);

  if (!open) return null;

  const existingGalleryImages = isEditMode
    ? (equipment?.images ?? []).filter(
        (img) => !removedImageIds.includes(img.imageId),
      )
    : [];
  const showLegacyImage =
    isEditMode &&
    existingGalleryImages.length === 0 &&
    Boolean(equipment?.imageUrl) &&
    !removeLegacyImage;

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleBackdropClose = () => {
    if (submitting) return;
    if (hasUnsavedChanges) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  };

  const validateStep1 = (): boolean => {
    setFormError("");
    const errors: Record<string, string> = {};

    if (!isEditMode && !spaceId.trim()) {
      addError(errors, "spaceId", "Please select a studio or darkroom space.");
    }
    addError(
      errors,
      "equipmentType",
      requiredText(equipmentType, "Equipment type", { min: 1, max: 20 }),
    );
    addError(
      errors,
      "name",
      requiredText(name, "Equipment name", { min: 2, max: 200 }),
    );
    addError(
      errors,
      "category",
      requiredText(category, "Category", { min: 1, max: 100 }),
    );
    if (rentalPrice.trim() !== "") {
      addError(
        errors,
        "rentalPrice",
        numberError(rentalPrice, "Rental price", {
          required: false,
          min: 0,
          max: 9999999999.99,
        }),
      );
    }
    addError(errors, "variant", optionalText(variant, "Variant / model", 150));
    addError(
      errors,
      "description",
      optionalText(description, "Description", 1000),
    );

    const hasIncompleteSpec = specRows.some(
      (row) => (row.key.trim() !== "") !== (row.value.trim() !== ""),
    );
    if (hasIncompleteSpec) {
      addError(
        errors,
        "specificationsJson",
        "Fill in both attribute and value for each specification row, or remove empty rows.",
      );
    }
    const serializedSpecs = serializeSpecs(specRows);
    if (serializedSpecs) {
      addError(
        errors,
        "specificationsJson",
        jsonObjectError(serializedSpecs, "Specifications"),
      );
    }

    const summary = validationMessage(errors);
    if (summary) {
      setFieldErrors(errors);
      setFormError(summary);
      return false;
    }

    setFieldErrors({});
    return true;
  };

  const validateStep2 = (): boolean => {
    setFormError("");
    if (imageError) {
      setFieldErrors({ image: imageError });
      setFormError(imageError);
      return false;
    }
    setFieldErrors({});
    return true;
  };

  const validateStep3 = (): boolean => {
    setFormError("");
    const errors: Record<string, string> = {};

    if (units.length === 0) {
      addError(errors, "units", "Add at least one equipment unit.");
    }

    const seenSerials = new Map<string, number>();

    units.forEach((unit, idx) => {
      const serialKey = `unit.${unit.id}.serial_number`;
      const noteKey = `unit.${unit.id}.status_note`;

      const serialErr = requiredText(
        unit.serial_number,
        isEditMode ? "Serial number" : `Unit #${idx + 1} serial number`,
        { min: 1, max: 100 },
      );
      if (serialErr) {
        addError(errors, serialKey, serialErr);
      } else {
        const normalized = unit.serial_number.trim().toUpperCase();
        if (seenSerials.has(normalized)) {
          addError(
            errors,
            serialKey,
            `Duplicate serial number "${unit.serial_number.trim()}". Each unit must have a unique serial number.`,
          );
        } else {
          seenSerials.set(normalized, idx);
        }
      }

      if (isEditMode) {
        addError(
          errors,
          noteKey,
          optionalText(unit.status_note, "Status note", 1000),
        );
      }
    });

    const summary = validationMessage(errors);
    if (summary) {
      setFieldErrors(errors);
      setFormError(summary);
      return false;
    }

    setFieldErrors({});
    return true;
  };

  const handleNextStep = () => {
    if (step === 1) {
      if (validateStep1()) setStep(2);
      return;
    }
    if (step === 2) {
      if (validateStep2()) setStep(3);
    }
  };

  const handleSelectStep = (targetStep: EquipmentModalStep) => {
    if (targetStep === step || submitting) return;
    if (targetStep < step) {
      setFormError("");
      setFieldErrors({});
      setStep(targetStep);
      return;
    }
    if (step === 1) {
      if (!validateStep1()) return;
      if (targetStep === 2) {
        setStep(2);
        return;
      }
      if (validateStep2()) setStep(3);
      return;
    }
    if (step === 2 && targetStep === 3) {
      if (validateStep2()) setStep(3);
    }
  };

  const handleSelectImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImageError("");
    setFormError("");
    clearFieldError("image");
    try {
      const preparedList: File[] = [];
      for (const file of Array.from(files)) {
        preparedList.push(await prepareImageForUpload(file));
      }
      setNewImageFiles((prev) => [...prev, ...preparedList]);
    } catch (err) {
      setImageError(
        err instanceof Error ? err.message : "Could not process image.",
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveNewImage = (index: number) => {
    setNewImageFiles((prev) => prev.filter((_, idx) => idx !== index));
    setImageError("");
    clearFieldError("image");
  };

  const handleRemoveExistingImage = (imageId: string) => {
    setRemovedImageIds((prev) =>
      prev.includes(imageId) ? prev : [...prev, imageId],
    );
  };

  const handleAddUnit = () => {
    setUnits((prev) => [...prev, createEmptyUnit(prev.length)]);
    clearFieldError("units");
  };

  const handleRemoveUnit = (unitId: string) => {
    setUnits((prev) =>
      prev.length <= 1 ? prev : prev.filter((item) => item.id !== unitId),
    );
    clearFieldError(`unit.${unitId}.serial_number`);
    clearFieldError(`unit.${unitId}.status_note`);
  };

  const handleUpdateUnit = (
    unitId: string,
    field: "serial_number" | "status_note",
    value: string,
  ) => {
    setUnits((prev) =>
      prev.map((item) =>
        item.id === unitId ? { ...item, [field]: value } : item,
      ),
    );
    clearFieldError(`unit.${unitId}.${field}`);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step !== 3) {
      handleNextStep();
      return;
    }

    if (!validateStep1()) {
      setStep(1);
      return;
    }
    if (!validateStep2()) {
      setStep(2);
      return;
    }
    if (!validateStep3()) return;

    const parsedPrice =
      rentalPrice.trim() === "" ? null : Number(rentalPrice.trim());
    const serializedSpecs = serializeSpecs(specRows);
    const imageOptions: EquipmentModalImageOptions = {
      newImageFiles,
      removedImageIds,
      removeLegacyImage,
    };

    if (isEditMode) {
      const unit = units[0];
      onUpdate?.(
        {
          equipmentType: equipmentType.trim(),
          name: name.trim(),
          category: category.trim(),
          serialNumber: unit.serial_number.trim().toUpperCase(),
          variant: variant.trim() || null,
          description: description.trim() || null,
          specificationsJson: serializedSpecs,
          rentalPrice: parsedPrice,
          status,
          conditionStatus,
          statusNote: unit.status_note.trim() || null,
        },
        imageOptions,
      );
      return;
    }

    const payloads: ProviderEquipmentCreateRequest[] = units.map((unit) => ({
      spaceId: spaceId.trim(),
      equipmentType: equipmentType.trim(),
      name: name.trim(),
      category: category.trim(),
      serialNumber: unit.serial_number.trim().toUpperCase(),
      variant: variant.trim() || null,
      description: description.trim() || null,
      specificationsJson: serializedSpecs,
      rentalPrice: parsedPrice,
    }));
    onCreate?.(payloads, imageOptions);
  };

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
          aria-labelledby="equipment-modal-title"
          className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl sm:max-h-[calc(100dvh-2rem)]"
          onMouseDown={(event) => event.stopPropagation()}
        >
          {/* Header */}
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#eeeeea] px-5 py-4 sm:px-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#64665f]">
                Equipment management
              </p>
              <h2
                id="equipment-modal-title"
                className="mt-1 text-xl font-semibold text-[#20221f]"
              >
                {isEditMode ? "Edit equipment" : "Add new equipment"}
              </h2>
              <p className="mt-1 text-sm text-[#64665f]">
                {isEditMode
                  ? "Update the details, photos, and serial number of this equipment."
                  : "Complete all 3 steps to register one or more serialized equipment units."}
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

          {/* 3-step stepper */}
          <nav
            aria-label="Form steps"
            className="shrink-0 border-b border-[#eeeeea] bg-[#fafaf8] px-5 py-3 sm:px-6"
          >
            <ol className="grid grid-cols-3 gap-2 sm:gap-4">
              {MODAL_STEPS.map(({ step: stepNumber, title, subtitle }) => {
                const isActive = step === stepNumber;
                const isCompleted = step > stepNumber;
                return (
                  <li key={stepNumber}>
                    <button
                      type="button"
                      onClick={() => handleSelectStep(stepNumber)}
                      aria-current={isActive ? "step" : undefined}
                      className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors ${
                        isActive
                          ? "bg-white shadow-xs ring-1 ring-[#39724b]/30"
                          : "hover:bg-white/70"
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                          isCompleted
                            ? "bg-[#39724b] text-white"
                            : isActive
                              ? "border-2 border-[#39724b] bg-[#eef5f0] text-[#2f603e]"
                              : "border border-[#cfd2c8] bg-white text-[#64665f]"
                        }`}
                      >
                        {isCompleted ? <Check size={13} /> : stepNumber}
                      </span>
                      <span className="min-w-0">
                        <span
                          className={`block truncate text-xs font-semibold ${
                            isActive || isCompleted
                              ? "text-[#20221f]"
                              : "text-[#64665f]"
                          }`}
                        >
                          {title}
                        </span>
                        <span className="hidden truncate text-[11px] text-[#777973] sm:block">
                          {subtitle}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          <form
            noValidate
            onSubmit={handleSubmit}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
              {error && (
                <p
                  role="alert"
                  className="mb-4 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339]"
                >
                  {error}
                </p>
              )}
              {formError && (
                <p
                  role="alert"
                  className="mb-4 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339]"
                >
                  {formError}
                </p>
              )}

              {/* STEP 1: BASIC INFO */}
              {step === 1 && (
                <div className="grid gap-3.5 sm:grid-cols-2">
                  {!isEditMode && (
                    <div className="grid gap-1.5">
                      <label
                        htmlFor="equipment-space"
                        className="text-sm font-medium text-[#343630]"
                      >
                        Space <span className="text-[#a34d42]">*</span>
                      </label>
                      <select
                        id="equipment-space"
                        value={spaceId}
                        onChange={(event) => {
                          const nextId = event.target.value;
                          setSpaceId(nextId);
                          const matched = spaces.find(
                            (s) => s.spaceId === nextId,
                          );
                          if (matched?.type) {
                            setEquipmentType(matched.type);
                          }
                          clearFieldError("spaceId");
                        }}
                        className={`${inputClassName} ${fieldErrors.spaceId ? inputErrorClassName : ""}`}
                      >
                        <option value="" disabled>
                          Select a studio or darkroom
                        </option>
                        {spaces.map((space) => (
                          <option key={space.spaceId} value={space.spaceId}>
                            {space.name} ({space.type})
                          </option>
                        ))}
                      </select>
                      <FieldError message={fieldErrors.spaceId} />
                    </div>
                  )}

                  <div className="grid gap-1.5">
                    <label
                      htmlFor="equipment-type"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Equipment type <span className="text-[#a34d42]">*</span>
                    </label>
                    <select
                      id="equipment-type"
                      value={equipmentType}
                      onChange={(event) => {
                        setEquipmentType(event.target.value);
                        clearFieldError("equipmentType");
                      }}
                      className={`${inputClassName} ${fieldErrors.equipmentType ? inputErrorClassName : ""}`}
                    >
                      {!EQUIPMENT_TYPES.includes(
                        equipmentType as (typeof EQUIPMENT_TYPES)[number],
                      ) &&
                        equipmentType && (
                          <option value={equipmentType}>{equipmentType}</option>
                        )}
                      {EQUIPMENT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <FieldError message={fieldErrors.equipmentType} />
                  </div>

                  <div className="grid gap-1.5">
                    <label
                      htmlFor="equipment-name"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Equipment name <span className="text-[#a34d42]">*</span>
                    </label>
                    <input
                      id="equipment-name"
                      type="text"
                      maxLength={200}
                      value={name}
                      onChange={(event) => {
                        setName(event.target.value);
                        clearFieldError("name");
                      }}
                      placeholder="e.g. Hasselblad 500C/M"
                      className={`${inputClassName} ${fieldErrors.name ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.name} />
                  </div>

                  <div className="grid gap-1.5">
                    <label
                      htmlFor="equipment-category"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Category <span className="text-[#a34d42]">*</span>
                    </label>
                    <select
                      id="equipment-category"
                      value={category}
                      onChange={(event) => {
                        setCategory(event.target.value);
                        clearFieldError("category");
                      }}
                      className={`${inputClassName} ${fieldErrors.category ? inputErrorClassName : ""}`}
                    >
                      {!EQUIPMENT_CATEGORIES.includes(
                        category as (typeof EQUIPMENT_CATEGORIES)[number],
                      ) &&
                        category && <option value={category}>{category}</option>}
                      {EQUIPMENT_CATEGORIES.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                    <FieldError message={fieldErrors.category} />
                  </div>

                  <div className="grid gap-1.5">
                    <label
                      htmlFor="equipment-variant"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Variant / Model{" "}
                      <span className="font-normal text-[#64665f]">
                        (optional)
                      </span>
                    </label>
                    <input
                      id="equipment-variant"
                      type="text"
                      maxLength={150}
                      value={variant}
                      onChange={(event) => {
                        setVariant(event.target.value);
                        clearFieldError("variant");
                      }}
                      placeholder="e.g. 80mm f/2.8 Planar"
                      className={`${inputClassName} ${fieldErrors.variant ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.variant} />
                  </div>

                  <div className="grid gap-1.5">
                    <label
                      htmlFor="equipment-rental-price"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Rental price (VND/h){" "}
                      <span className="font-normal text-[#64665f]">
                        (optional)
                      </span>
                    </label>
                    <input
                      id="equipment-rental-price"
                      type="number"
                      min={0}
                      step="0.01"
                      value={rentalPrice}
                      onChange={(event) => {
                        setRentalPrice(event.target.value);
                        clearFieldError("rentalPrice");
                      }}
                      placeholder="e.g. 350000"
                      className={`${inputClassName} ${fieldErrors.rentalPrice ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.rentalPrice} />
                  </div>

                  {isEditMode && (
                    <>
                      <div className="grid gap-1.5">
                        <label
                          htmlFor="equipment-status"
                          className="text-sm font-medium text-[#343630]"
                        >
                          Status <span className="text-[#a34d42]">*</span>
                        </label>
                        <select
                          id="equipment-status"
                          value={status}
                          onChange={(event) =>
                            setStatus(
                              event.target.value as ProviderEquipmentStatus,
                            )
                          }
                          className={inputClassName}
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid gap-1.5">
                        <label
                          htmlFor="equipment-condition"
                          className="text-sm font-medium text-[#343630]"
                        >
                          Condition <span className="text-[#a34d42]">*</span>
                        </label>
                        <select
                          id="equipment-condition"
                          value={conditionStatus}
                          onChange={(event) =>
                            setConditionStatus(
                              event.target
                                .value as ProviderEquipmentConditionStatus,
                            )
                          }
                          className={inputClassName}
                        >
                          {CONDITION_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}

                  <div className="grid gap-1.5 sm:col-span-2">
                    <label
                      htmlFor="equipment-description"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Description{" "}
                      <span className="font-normal text-[#64665f]">
                        (optional)
                      </span>
                    </label>
                    <textarea
                      id="equipment-description"
                      rows={2}
                      value={description}
                      onChange={(event) => {
                        setDescription(event.target.value);
                        clearFieldError("description");
                      }}
                      placeholder="Describe this equipment..."
                      className={`${textareaClassName} ${fieldErrors.description ? inputErrorClassName : ""}`}
                    />
                    <FieldError message={fieldErrors.description} />
                  </div>

                  <div className="grid gap-2 text-sm font-medium text-[#343630] sm:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Specifications{" "}
                        <span className="font-normal text-[#64665f]">
                          (optional)
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSpecRows((prev) => [
                            ...prev,
                            {
                              id: `spec-${Date.now()}-${prev.length}`,
                              key: "",
                              value: "",
                            },
                          ]);
                          clearFieldError("specificationsJson");
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-[#d8d8d1] bg-white px-2.5 text-xs font-semibold text-[#39724b] hover:bg-[#f3f5ef]"
                      >
                        <Plus size={13} />
                        Add spec
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {quickSpecKeys.map((presetKey) => {
                        const alreadyAdded = specRows.some(
                          (row) =>
                            row.key.trim().toLowerCase() ===
                            presetKey.toLowerCase(),
                        );
                        return (
                          <button
                            key={presetKey}
                            type="button"
                            disabled={alreadyAdded}
                            onClick={() => {
                              setSpecRows((prev) => [
                                ...prev,
                                {
                                  id: `spec-${Date.now()}-${presetKey}`,
                                  key: presetKey,
                                  value: "",
                                },
                              ]);
                              clearFieldError("specificationsJson");
                            }}
                            className="rounded-full border border-[#d8d8d1] bg-[#fafaf8] px-2.5 py-0.5 text-xs font-medium text-[#454741] transition-colors hover:border-[#39724b] hover:bg-[#eef5f0] hover:text-[#2f603e] disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            + {presetKey}
                          </button>
                        );
                      })}
                    </div>
                    {specRows.length > 0 && (
                      <div className="grid gap-2 rounded-lg border border-[#e8e8e2] bg-[#fafaf8] p-3">
                        {specRows.map((row) => (
                          <div
                            key={row.id}
                            className="grid grid-cols-[1fr_1.4fr_auto] items-center gap-2"
                          >
                            <input
                              type="text"
                              value={row.key}
                              onChange={(event) => {
                                setSpecRows((prev) =>
                                  prev.map((item) =>
                                    item.id === row.id
                                      ? { ...item, key: event.target.value }
                                      : item,
                                  ),
                                );
                                clearFieldError("specificationsJson");
                              }}
                              placeholder="Attribute (e.g. Mount)"
                              className="h-9 w-full rounded-md border border-[#d8d8d1] bg-white px-2.5 text-xs text-[#343630] outline-none focus:border-[#39724b]"
                            />
                            <input
                              type="text"
                              value={row.value}
                              onChange={(event) => {
                                setSpecRows((prev) =>
                                  prev.map((item) =>
                                    item.id === row.id
                                      ? { ...item, value: event.target.value }
                                      : item,
                                  ),
                                );
                                clearFieldError("specificationsJson");
                              }}
                              placeholder="Value (e.g. Hasselblad V, 120mm)"
                              className="h-9 w-full rounded-md border border-[#d8d8d1] bg-white px-2.5 text-xs text-[#343630] outline-none focus:border-[#39724b]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setSpecRows((prev) =>
                                  prev.filter((item) => item.id !== row.id),
                                );
                                clearFieldError("specificationsJson");
                              }}
                              aria-label="Remove specification"
                              className="flex h-9 w-9 items-center justify-center rounded-md text-[#a34d42] hover:bg-[#fbefed]"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <FieldError message={fieldErrors.specificationsJson} />
                  </div>
                </div>
              )}

              {/* STEP 2: MULTIPLE IMAGES */}
              {step === 2 && (
                <div className="grid gap-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[#20221f]">
                        Equipment photos{" "}
                        <span className="font-normal text-[#64665f]">
                          (optional)
                        </span>
                      </h3>
                      <p className="mt-1 text-xs text-[#64665f]">
                        Upload one or more clear photos (JPG, PNG, WebP up to 10
                        MB each).
                      </p>
                    </div>
                    <div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(event) =>
                          void handleSelectImages(event.target.files)
                        }
                      />
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#39724b] bg-[#eef5f0] px-3.5 text-xs font-semibold text-[#2f603e] hover:bg-[#e1efe5] disabled:opacity-50"
                      >
                        <ImagePlus size={14} />
                        Add photos
                      </button>
                    </div>
                  </div>

                  <FieldError message={imageError || fieldErrors.image} />

                  {existingGalleryImages.length === 0 &&
                  !showLegacyImage &&
                  newPreviewUrls.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-[#cfd2c8] bg-[#fafaf8] p-8 text-center">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#eef5f0] text-[#39724b]">
                        <ImagePlus size={22} />
                      </div>
                      <p className="text-sm font-medium text-[#343630]">
                        No photos selected yet.
                      </p>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#d8d8d1] bg-white px-4 text-xs font-semibold text-[#343630] hover:bg-[#f0f0ec]"
                      >
                        <ImagePlus size={14} />
                        Choose photos
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {existingGalleryImages.map((img) => (
                        <div
                          key={img.imageId}
                          className="relative aspect-4/3 overflow-hidden rounded-md border border-[#e0e0da] bg-[#f0f0ec]"
                        >
                          <ResolvedImage
                            src={img.imageUrl}
                            alt={name || equipment?.name || "Equipment photo"}
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() =>
                              handleRemoveExistingImage(img.imageId)
                            }
                            aria-label="Remove existing photo"
                            className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-md bg-white/90 text-[#a34d42] shadow-xs hover:bg-[#fbefed]"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}

                      {showLegacyImage && equipment?.imageUrl && (
                        <div className="relative aspect-4/3 overflow-hidden rounded-md border border-[#e0e0da] bg-[#f0f0ec]">
                          <ResolvedImage
                            src={equipment.imageUrl}
                            alt={name || equipment.name}
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => setRemoveLegacyImage(true)}
                            aria-label="Remove existing photo"
                            className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-md bg-white/90 text-[#a34d42] shadow-xs hover:bg-[#fbefed]"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}

                      {newPreviewUrls.map((url, idx) => (
                        <div
                          key={url}
                          className="relative aspect-4/3 overflow-hidden rounded-md border border-[#9dbba5] bg-[#f0f0ec]"
                        >
                          <ResolvedImage
                            src={url}
                            alt={newImageFiles[idx]?.name || "New photo"}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute bottom-1.5 left-1.5 rounded bg-[#2f603e]/90 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            New
                          </span>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleRemoveNewImage(idx)}
                            aria-label="Remove selected photo"
                            className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-md bg-white/90 text-[#a34d42] shadow-xs hover:bg-[#fbefed]"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3: SERIAL NUMBER(S) & STATUS NOTE */}
              {step === 3 && (
                <div className="grid gap-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#20221f]">
                        {isEditMode
                          ? "Serial number & status note"
                          : `Serialized equipment units (${units.length})`}
                      </h3>
                      <p className="mt-1 text-xs text-[#64665f]">
                        {isEditMode
                          ? "Each equipment item is uniquely identified by its serial number."
                          : "Each physical unit requires a unique serial number. You can add multiple units at once."}
                      </p>
                    </div>
                    {!isEditMode && (
                      <button
                        type="button"
                        onClick={handleAddUnit}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#39724b] bg-[#eef5f0] px-3 text-xs font-semibold text-[#2f603e] transition-colors hover:bg-[#e1efe5]"
                      >
                        <Plus size={14} />
                        Add unit
                      </button>
                    )}
                  </div>

                  <FieldError message={fieldErrors.units} />

                  <div className="grid gap-3">
                    {units.map((unit, index) => {
                      const serialErr =
                        fieldErrors[`unit.${unit.id}.serial_number`];
                      const noteErr =
                        fieldErrors[`unit.${unit.id}.status_note`];
                      return (
                        <div
                          key={unit.id}
                          className="rounded-lg border border-[#e0e0da] bg-[#fafaf8] p-4"
                        >
                          {!isEditMode && (
                            <div className="mb-3 flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                                Unit #{index + 1}
                              </span>
                              {units.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveUnit(unit.id)}
                                  aria-label={`Remove unit #${index + 1}`}
                                  className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-[#a34d42] hover:bg-[#fbefed]"
                                >
                                  <Trash2 size={13} />
                                  Remove
                                </button>
                              )}
                            </div>
                          )}

                          <div
                            className={`grid gap-3 ${isEditMode ? "sm:grid-cols-2" : ""}`}
                          >
                            <div className="grid gap-1.5">
                              <label
                                htmlFor={`unit-serial-${unit.id}`}
                                className="text-sm font-medium text-[#343630]"
                              >
                                Serial number{" "}
                                <span className="text-[#a34d42]">*</span>
                              </label>
                              <input
                                id={`unit-serial-${unit.id}`}
                                type="text"
                                maxLength={100}
                                value={unit.serial_number}
                                onChange={(event) =>
                                  handleUpdateUnit(
                                    unit.id,
                                    "serial_number",
                                    event.target.value,
                                  )
                                }
                                placeholder="e.g. SN-HB500-001"
                                className={`${inputClassName} font-mono uppercase ${serialErr ? inputErrorClassName : ""}`}
                              />
                              <FieldError message={serialErr} />
                            </div>

                            {isEditMode && (
                              <div className="grid gap-1.5">
                                <label
                                  htmlFor={`unit-note-${unit.id}`}
                                  className="text-sm font-medium text-[#343630]"
                                >
                                  Status note{" "}
                                  <span className="font-normal text-[#64665f]">
                                    (optional)
                                  </span>
                                </label>
                                <input
                                  id={`unit-note-${unit.id}`}
                                  type="text"
                                  maxLength={1000}
                                  value={unit.status_note}
                                  onChange={(event) =>
                                    handleUpdateUnit(
                                      unit.id,
                                      "status_note",
                                      event.target.value,
                                    )
                                  }
                                  placeholder="e.g. Minor scratch on body, lens clean"
                                  className={`${inputClassName} ${noteErr ? inputErrorClassName : ""}`}
                                />
                                <FieldError message={noteErr} />
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <ModalFooter>
              {step > 1 ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={submitting}
                  onClick={() => {
                    setFormError("");
                    setFieldErrors({});
                    setStep((prev) => (prev - 1) as EquipmentModalStep);
                  }}
                >
                  Back
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={submitting}
                  onClick={handleBackdropClose}
                >
                  Cancel
                </Button>
              )}

              {step < 3 ? (
                <Button
                  type="button"
                  variant="primary"
                  disabled={submitting}
                  onClick={handleNextStep}
                >
                  Next
                </Button>
              ) : (
                <Button type="submit" variant="primary" disabled={submitting}>
                  {submitting
                    ? "Saving…"
                    : isEditMode
                      ? "Save changes"
                      : units.length > 1
                        ? `Add ${units.length} units`
                        : "Add equipment"}
                </Button>
              )}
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
