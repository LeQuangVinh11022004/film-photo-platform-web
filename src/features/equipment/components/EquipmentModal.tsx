"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ImagePlus, Trash2, X } from "lucide-react";
import { validateEquipmentImageFile } from "@/features/equipment/api";
import type {
  ProviderEquipment,
  ProviderEquipmentConditionStatus,
  ProviderEquipmentCreateRequest,
  ProviderEquipmentStatus,
  ProviderEquipmentUpdateRequest,
} from "@/features/equipment";
import type { ProviderSpace } from "@/features/provider-space";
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
  const [specificationsJson, setSpecificationsJson] = useState(
    equipment?.specificationsJson ?? "",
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

  const displayedImageUrl =
    previewUrl ??
    (isEditMode && !removeExistingImage ? equipment?.imageUrl ?? null : null);

  const handleSelectImage = (file: File | undefined) => {
    if (!file) return;
    const validationError = validateEquipmentImageFile(file);
    if (validationError) {
      setImageError(validationError);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setImageError("");
    setSelectedImageFile(file);
    setRemoveExistingImage(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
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
    addError(errors, "specificationsJson", jsonObjectError(specificationsJson, "Specifications JSON"));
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
      specificationsJson: specificationsJson.trim() || null,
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/35 p-3 sm:p-4"
      onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="equipment-modal-title"
        className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl sm:max-h-[calc(100dvh-2rem)]"
        onClick={(event) => event.stopPropagation()}>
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
              Rental price (VND)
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

            <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
              Specifications JSON (optional)
              <input
                type="text"
                value={specificationsJson}
                onChange={(event) => setSpecificationsJson(event.target.value)}
                placeholder='e.g. {"mount":"FE","format":"35mm"}'
                className={inputClassName}
              />
            </label>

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
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(event) =>
                      handleSelectImage(event.target.files?.[0])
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
  );
}
