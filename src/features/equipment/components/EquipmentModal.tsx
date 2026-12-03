"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ImagePlus, Plus, Trash2, X } from "lucide-react";
import { prepareImageForUpload } from "@/shared/utils/imageUpload";
import type {
  ProviderEquipment,
  ProviderEquipmentConditionStatus,
  ProviderEquipmentCreateRequest,
  ProviderEquipmentStatus,
  ProviderEquipmentUpdateRequest,
} from "@/features/equipment";
import type { ProviderSpace } from "@/features/provider-space";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { ResolvedImage } from "@/shared/components/ResolvedImage";
import {
  addError,
  isBlank,
  jsonObjectError,
  numberError,
  optionalText,
  requiredText,
  validationMessage,
} from "@/shared/utils/validation";

export type EquipmentModalImageOptions = {
  imageFile?: File | null;
  removeImage?: boolean;
};

type EquipmentModalProps = {
  open: boolean;
  mode: "create" | "edit";
  spaces: ProviderSpace[];
  equipment?: ProviderEquipment | null;
  error?: string;
  submitting?: boolean;
  onClose: () => void;
  onCreate: (
    data: ProviderEquipmentCreateRequest,
    imageOptions?: EquipmentModalImageOptions,
  ) => void;
  onUpdate: (
    data: ProviderEquipmentUpdateRequest,
    imageOptions?: EquipmentModalImageOptions,
  ) => void;
};

const inputClassName =
  "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none transition-colors focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

const textareaClassName =
  "min-h-20 w-full resize-y rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm text-[#343630] outline-none transition-colors focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

const categories = [
  "Camera",
  "Lens",
  "Lighting",
  "Darkroom",
  "Enlarger",
  "Film Processor",
  "Audio",
  "Support",
  "Other",
];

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

function parseInitialSpecs(raw: string | null | undefined): SpecRow[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return Object.entries(parsed as Record<string, unknown>).map(([k, v], idx) => ({
        id: `spec-${idx}-${k}`,
        key: k,
        value: Array.isArray(v) ? v.join(", ") : v == null ? "" : String(v),
      }));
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

const conditionOptions: { value: ProviderEquipmentConditionStatus; label: string }[] = [
  { value: "GOOD", label: "Good (GOOD)" },
  { value: "NEEDS_REPAIR", label: "Needs Repair (NEEDS_REPAIR)" },
  { value: "DAMAGED", label: "Damaged (DAMAGED)" },
  { value: "UNDER_MAINTENANCE", label: "Under Maintenance (UNDER_MAINTENANCE)" },
];

export function EquipmentModal({
  open,
  mode,
  spaces,
  equipment,
  error,
  submitting = false,
  onClose,
  onCreate,
  onUpdate,
}: EquipmentModalProps) {
  const isEditMode = mode === "edit";
  const [spaceId, setSpaceId] = useState(
    equipment?.spaceId ?? spaces[0]?.spaceId ?? "",
  );
  const selectedSpace = spaces.find((s) => s.spaceId === spaceId);
  const derivedSpaceType =
    equipment?.spaceType?.toUpperCase() === "DARKROOM" ||
    selectedSpace?.type?.toUpperCase() === "DARKROOM"
      ? "DARKROOM"
      : "STUDIO";
  const [name, setName] = useState(equipment?.name ?? "");
  const [category, setCategory] = useState(
    equipment?.category ?? (derivedSpaceType === "DARKROOM" ? "Enlarger" : "Camera"),
  );
  const [variant, setVariant] = useState(equipment?.variant ?? "");
  const [description, setDescription] = useState(equipment?.description ?? "");
  const [specRows, setSpecRows] = useState<SpecRow[]>(() =>
    parseInitialSpecs(equipment?.specificationsJson),
  );
  const [quantityTotal, setQuantityTotal] = useState(
    equipment ? String(equipment.quantityTotal) : "1",
  );
  const [rentalPrice, setRentalPrice] = useState(
    equipment?.rentalPrice != null ? String(equipment.rentalPrice) : "",
  );
  const [status, setStatus] = useState<ProviderEquipmentStatus>(
    equipment?.status?.toUpperCase() === "INACTIVE" ? "INACTIVE" : "ACTIVE",
  );
  const [conditionStatus, setConditionStatus] =
    useState<ProviderEquipmentConditionStatus>(
      (equipment?.conditionStatus?.toUpperCase() as ProviderEquipmentConditionStatus) ||
        "GOOD",
    );
  const [statusNote, setStatusNote] = useState(equipment?.statusNote ?? "");
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [removeExistingImage, setRemoveExistingImage] = useState(false);
  const [imageError, setImageError] = useState("");
  const [formError, setFormError] = useState("");
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [initialSnapshot] = useState(() => ({
    spaceId: equipment?.spaceId ?? spaces[0]?.spaceId ?? "",
    name: equipment?.name ?? "",
    category:
      equipment?.category ?? (derivedSpaceType === "DARKROOM" ? "Enlarger" : "Camera"),
    variant: equipment?.variant ?? "",
    description: equipment?.description ?? "",
    specsSignature: JSON.stringify(
      parseInitialSpecs(equipment?.specificationsJson).map(({ key, value }) => ({ key, value })),
    ),
    quantityTotal: equipment ? String(equipment.quantityTotal) : "1",
    rentalPrice: equipment?.rentalPrice != null ? String(equipment.rentalPrice) : "",
    status: (equipment?.status?.toUpperCase() === "INACTIVE"
      ? "INACTIVE"
      : "ACTIVE") as ProviderEquipmentStatus,
    conditionStatus:
      ((equipment?.conditionStatus?.toUpperCase() as ProviderEquipmentConditionStatus) ||
        "GOOD") as ProviderEquipmentConditionStatus,
    statusNote: equipment?.statusNote ?? "",
  }));

  const hasUnsavedChanges = useMemo(() => {
    const currentSpecsSignature = JSON.stringify(
      specRows.map(({ key, value }) => ({ key, value })),
    );
    return (
      spaceId !== initialSnapshot.spaceId ||
      name !== initialSnapshot.name ||
      category !== initialSnapshot.category ||
      variant !== initialSnapshot.variant ||
      description !== initialSnapshot.description ||
      currentSpecsSignature !== initialSnapshot.specsSignature ||
      quantityTotal !== initialSnapshot.quantityTotal ||
      rentalPrice !== initialSnapshot.rentalPrice ||
      status !== initialSnapshot.status ||
      conditionStatus !== initialSnapshot.conditionStatus ||
      statusNote !== initialSnapshot.statusNote ||
      selectedImageFile !== null ||
      removeExistingImage
    );
  }, [
    spaceId,
    name,
    category,
    variant,
    description,
    specRows,
    quantityTotal,
    rentalPrice,
    status,
    conditionStatus,
    statusNote,
    selectedImageFile,
    removeExistingImage,
    initialSnapshot,
  ]);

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

  const displayedImageUrl =
    previewUrl ??
    (isEditMode && !removeExistingImage ? equipment?.imageUrl ?? null : null);

  const handleSelectImage = async (file: File | undefined) => {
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
  };

  const handleRemoveImage = () => {
    setImageError("");
    if (selectedImageFile) {
      setSelectedImageFile(null);
      if (!isEditMode || !equipment?.imageUrl) {
        setRemoveExistingImage(false);
      }
    } else if (isEditMode && equipment?.imageUrl) {
      setRemoveExistingImage(true);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");

    const errors: Record<string, string> = {};
    if (!isEditMode) addError(errors, "spaceId", requiredText(spaceId, "Studio or darkroom"));
    addError(errors, "name", requiredText(name, "Equipment name", { min: 2, max: 200 }));
    addError(errors, "category", requiredText(category, "Category", { min: 1, max: 100 }));
    addError(errors, "quantityTotal", numberError(quantityTotal, "Total quantity", { required: true, min: 1, max: 2147483647, integer: true }));
    addError(errors, "rentalPrice", numberError(rentalPrice, "Rental price", { required: true, min: 0, max: 9999999999.99 }));
    addError(errors, "status", ["ACTIVE", "INACTIVE"].includes(status) ? "" : "Select a valid status.");
    addError(errors, "conditionStatus", ["GOOD", "NEEDS_REPAIR", "DAMAGED", "UNDER_MAINTENANCE"].includes(conditionStatus) ? "" : "Select a valid condition status.");
    addError(errors, "variant", optionalText(variant, "Variant / model", 150));
    addError(errors, "description", optionalText(description, "Description", 1000));
    addError(errors, "statusNote", optionalText(statusNote, "Status note", 1000));
    const hasIncompleteSpec = specRows.some((row) => (row.key.trim() !== "") !== (row.value.trim() !== ""));
    if (hasIncompleteSpec) {
      addError(errors, "specificationsJson", "Fill in both attribute and value for each specification row, or remove empty rows.");
    }
    const serializedSpecs = serializeSpecs(specRows);
    if (serializedSpecs) {
      addError(errors, "specificationsJson", jsonObjectError(serializedSpecs, "Specifications"));
    }
    if (imageError) addError(errors, "image", imageError);

    const validationError = validationMessage(errors);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    const parsedQty = Number.parseInt(quantityTotal, 10);
    const parsedPrice = isBlank(rentalPrice) ? null : Number(rentalPrice);

    const common = {
      equipmentType: derivedSpaceType,
      name: name.trim(),
      category: category.trim(),
      variant: variant.trim() || null,
      description: description.trim() || null,
      specificationsJson: serializedSpecs,
      quantityTotal: parsedQty,
      rentalPrice: parsedPrice,
    };

    if (isEditMode) {
      onUpdate(
        {
          ...common,
          status,
          conditionStatus,
          statusNote: statusNote.trim() || null,
        },
        {
          imageFile: selectedImageFile,
          removeImage: removeExistingImage && !selectedImageFile,
        },
      );
    } else {
      onCreate(
        {
          spaceId,
          ...common,
        },
        {
          imageFile: selectedImageFile,
        },
      );
    }
  };

  return (
    <>
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/35 p-3 sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          handleBackdropClose();
        }
      }}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="equipment-modal-title"
        className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl sm:max-h-[calc(100dvh-2rem)]"
        onMouseDown={(event) => event.stopPropagation()}>
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#eeeeea] px-5 py-4 sm:px-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#777973]">
              Equipment management
            </p>
            <h2
              id="equipment-modal-title"
              className="mt-1 text-xl font-semibold text-[#20221f]">
              {isEditMode ? "Edit equipment" : "Add new equipment"}
            </h2>
            <p className="mt-1 text-sm text-[#777973]">
              {isEditMode
                ? "Update the details, condition, and image of this equipment."
                : "Add a new equipment item to your studio or darkroom."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#777973] transition-colors hover:bg-[#f0f0ec]">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="grid min-h-0 gap-3.5 overflow-y-auto px-5 py-4 sm:grid-cols-2 lg:grid-cols-3 sm:px-6">
            {error && (
              <p
                role="alert"
                className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339] sm:col-span-2">
                {error}
              </p>
            )}
            {formError && (
              <p
                role="alert"
                className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339] sm:col-span-2 lg:col-span-3">
                {formError}
              </p>
            )}

            {!isEditMode && (
              <label className="grid gap-1.5 text-sm font-medium text-[#343630] sm:col-span-2">
                Studio / Darkroom (Space)
                <select
                  required
                  value={spaceId}
                  onChange={(event) => setSpaceId(event.target.value)}
                  className={inputClassName}>
                  <option value="" disabled>
                    Select studio or darkroom
                  </option>
                  {spaces.map((space) => (
                    <option key={space.spaceId} value={space.spaceId}>
                      {space.name} ({space.type})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
              Equipment name
              <input
                type="text"
                required
                maxLength={200}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Hasselblad 500C/M"
                className={inputClassName}
              />
            </label>

            <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
              Owner type (EquipmentType)
              <input
                type="text"
                readOnly
                value={derivedSpaceType}
                className={`${inputClassName} bg-[#f8f8f5] text-[#777973]`}
              />
            </label>

            <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
              Category
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className={inputClassName}>
                {!categories.includes(category) && category && (
                  <option value={category}>{category}</option>
                )}
                {categories.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
              Variant / Model (optional)
              <input
                type="text"
                maxLength={150}
                value={variant}
                onChange={(event) => setVariant(event.target.value)}
                placeholder="e.g. 80mm f/2.8 Planar"
                className={inputClassName}
                required
              />
            </label>

            <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
              Total quantity
              <input
                type="number"
                required
                min={1}
                step={1}
                value={quantityTotal}
                onChange={(event) => setQuantityTotal(event.target.value)}
                className={inputClassName}
              />
            </label>

            <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
              Rental price (VND/h)
              <input
                type="number"
                min={0}
                step="0.01"
                value={rentalPrice}
                onChange={(event) => setRentalPrice(event.target.value)}
                placeholder="e.g. 350000"
                className={inputClassName}
                required
              />
            </label>

            {isEditMode && (
              <>
                <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
                  Status
                  <select
                    value={status}
                    onChange={(event) =>
                      setStatus(event.target.value as ProviderEquipmentStatus)
                    }
                    className={inputClassName}>
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </label>

                <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
                  Condition status
                  <select
                    value={conditionStatus}
                    onChange={(event) =>
                      setConditionStatus(
                        event.target.value as ProviderEquipmentConditionStatus,
                      )
                    }
                    className={inputClassName}>
                    {conditionOptions.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="grid gap-1.5 text-sm font-medium text-[#343630] sm:col-span-2 lg:col-span-3">
                  Status / Maintenance note (optional)
                  <input
                    type="text"
                    maxLength={1000}
                    value={statusNote}
                    onChange={(event) => setStatusNote(event.target.value)}
                    placeholder="Reason for status or condition change"
                    className={inputClassName}
                  />
                </label>
              </>
            )}

            <label className="grid gap-1.5 text-sm font-medium text-[#343630] sm:col-span-2">
              Description (optional)
              <textarea
                rows={2}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Describe this equipment item..."
                className={textareaClassName}
              />
            </label>

            <div className="grid gap-2 text-sm font-medium text-[#343630] sm:col-span-2 lg:col-span-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>Specifications <span className="font-normal text-[#777973]">(optional)</span></span>
                <button
                  type="button"
                  onClick={() =>
                    setSpecRows((prev) => [
                      ...prev,
                      { id: `spec-${Date.now()}-${prev.length}`, key: "", value: "" },
                    ])
                  }
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[#d8d8d1] bg-white px-2.5 text-xs font-semibold text-[#39724b] hover:bg-[#f3f5ef]"
                >
                  <Plus size={13} />
                  Add spec
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {quickSpecKeys.map((presetKey) => {
                  const alreadyAdded = specRows.some(
                    (row) => row.key.trim().toLowerCase() === presetKey.toLowerCase(),
                  );
                  return (
                    <button
                      key={presetKey}
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() =>
                        setSpecRows((prev) => [
                          ...prev,
                          { id: `spec-${Date.now()}-${presetKey}`, key: presetKey, value: "" },
                        ])
                      }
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
                    <div key={row.id} className="grid grid-cols-[1fr_1.4fr_auto] items-center gap-2">
                      <input
                        type="text"
                        value={row.key}
                        onChange={(event) =>
                          setSpecRows((prev) =>
                            prev.map((item) =>
                              item.id === row.id ? { ...item, key: event.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Attribute (e.g. Mount)"
                        className="h-9 w-full rounded-md border border-[#d8d8d1] bg-white px-2.5 text-xs text-[#343630] outline-none focus:border-[#39724b]"
                      />
                      <input
                        type="text"
                        value={row.value}
                        onChange={(event) =>
                          setSpecRows((prev) =>
                            prev.map((item) =>
                              item.id === row.id ? { ...item, value: event.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Value (e.g. Hasselblad V, 120mm)"
                        className="h-9 w-full rounded-md border border-[#d8d8d1] bg-white px-2.5 text-xs text-[#343630] outline-none focus:border-[#39724b]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSpecRows((prev) => prev.filter((item) => item.id !== row.id))
                        }
                        aria-label="Remove specification"
                        className="flex h-9 w-9 items-center justify-center rounded-md text-[#a34d42] hover:bg-[#fbefed]"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid gap-1.5 text-sm font-medium text-[#343630] sm:col-span-2 lg:col-span-3">
              <span>Equipment image (optional)</span>
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#e8e8e2] bg-[#fafaf8] p-3 font-normal">
                {displayedImageUrl ? (
                  <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-md border border-[#e0e0da] bg-[#f0f0ec]">
                    <ResolvedImage
                      src={displayedImageUrl}
                      alt={name || equipment?.name || "Equipment preview"}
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
                    onChange={(event) =>
                      void handleSelectImage(event.target.files?.[0])
                    }
                  />
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#d8d8d1] bg-white px-3 text-xs font-semibold text-[#343630] hover:bg-[#f0f0ec] disabled:opacity-50">
                    <ImagePlus size={14} />
                    {displayedImageUrl ? "Replace image" : "Upload image"}
                  </button>
                  {displayedImageUrl && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleRemoveImage}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#e6c3bd] bg-white px-3 text-xs font-semibold text-[#a34d42] hover:bg-[#fbefed] disabled:opacity-50">
                      <Trash2 size={14} />
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#eeeeea] bg-[#fafaf8] px-5 py-3.5 sm:px-6">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-md border border-[#d8d8d1] bg-white px-4 text-sm font-medium text-[#555750] hover:bg-[#f5f5f1]">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || (!isEditMode && !spaceId)}
              className="h-9 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white hover:bg-[#2f603e] disabled:opacity-60">
              {submitting
                ? "Saving…"
                : isEditMode
                  ? "Save changes"
                  : "Add equipment"}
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
