"use client";

import type { RefObject } from "react";
import { AlertCircle, Check, Plus, Trash2, X } from "lucide-react";
import type { ProviderSpaceImage } from "@/features/provider-space";
import {
  OPERATING_DAYS,
  formatOperatingHoursSummary,
  serializeOperatingHoursRules,
  type DayKey,
  type OperatingHoursRule,
} from "@/features/provider-space/operatingHours";
import { ResolvedImage } from "@/shared/components/ResolvedImage";

export type ImagePreviewItem = {
  id: string;
  file: File;
  previewUrl: string;
};

export type SpaceModalStep = 1 | 2 | 3;

export const inputClassName =
  "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none transition-colors focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15 disabled:cursor-not-allowed disabled:bg-[#f5f5f1] disabled:text-[#64665f]";

export const inputErrorClassName =
  "border-[#c97a70] focus:border-[#a34d42] focus:ring-[#a34d42]/15";

export const textareaClassName =
  "min-h-24 w-full resize-y rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm text-[#343630] outline-none transition-colors focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

export function parseAmenities(amenities: unknown): string[] {
  if (!amenities) return [];
  if (Array.isArray(amenities)) return amenities.map(String);
  if (typeof amenities === "string") {
    const trimmed = amenities.trim();
    if (
      (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
      (trimmed.startsWith("[") && trimmed.endsWith("]"))
    ) {
      try {
        return parseAmenities(JSON.parse(trimmed));
      } catch {
        return trimmed
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      }
    }
    return trimmed
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (typeof amenities === "object" && amenities !== null) {
    const list: string[] = [];
    for (const [key, value] of Object.entries(amenities as Record<string, unknown>)) {
      const label = key
        .replace(/([A-Z])/g, " $1")
        .replace(/^./, (str) => str.toUpperCase())
        .trim();
      if (value === true) {
        list.push(label);
      } else if (Array.isArray(value)) {
        list.push(...value.map(String).map((s) => s.trim()).filter(Boolean));
      } else if (typeof value === "string" && value) {
        list.push(value.trim());
      }
    }
    return list;
  }
  return [];
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1 flex items-start gap-1.5 text-xs text-[#9c4339]">
      <AlertCircle size={13} className="mt-0.5 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

export function SpaceModalStepper({
  currentStep,
  steps,
  onSelectStep,
}: {
  currentStep: SpaceModalStep;
  steps: { step: SpaceModalStep; title: string; subtitle: string }[];
  onSelectStep: (step: SpaceModalStep) => void;
}) {
  return (
    <nav
      aria-label="Form steps"
      className="shrink-0 border-b border-[#eeeeea] bg-[#fafaf8] px-5 py-3 sm:px-6"
    >
      <ol className="grid grid-cols-3 gap-2 sm:gap-4">
        {steps.map(({ step, title, subtitle }) => {
          const isActive = currentStep === step;
          const isCompleted = currentStep > step;
          return (
            <li key={step}>
              <button
                type="button"
                onClick={() => onSelectStep(step)}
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
                  {isCompleted ? <Check size={13} /> : step}
                </span>
                <span className="min-w-0">
                  <span
                    className={`block truncate text-xs font-semibold ${
                      isActive || isCompleted ? "text-[#20221f]" : "text-[#64665f]"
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
  );
}

export function SpaceImagesStep({
  entityLabel,
  entityName,
  inputId,
  imageInputRef,
  imagePreviews,
  existingImages,
  imageError,
  onImagesChange,
  onRemoveImage,
}: {
  entityLabel: string;
  entityName: string;
  inputId: string;
  imageInputRef: RefObject<HTMLInputElement | null>;
  imagePreviews: ImagePreviewItem[];
  existingImages?: ProviderSpaceImage[];
  imageError: string;
  onImagesChange: (files: FileList | null) => void;
  onRemoveImage: (index: number) => void;
}) {
  const hasExistingImages = Boolean(existingImages && existingImages.length > 0);

  return (
    <div className="grid grid-cols-1 gap-4 sm:col-span-12">
      <div>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-[#343630]">
            {entityLabel} images{" "}
            <span className="font-normal text-[#64665f]">(optional)</span>
          </label>
          {imagePreviews.length > 0 && (
            <span className="text-xs text-[#64665f]">
              {imagePreviews.length} {imagePreviews.length === 1 ? "image" : "images"} selected
            </span>
          )}
        </div>
        <input
          ref={imageInputRef}
          id={inputId}
          type="file"
          accept="image/*"
          multiple
          onChange={(event) => onImagesChange(event.target.files)}
          className="w-full rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm text-[#343630] file:mr-3 file:rounded file:border-0 file:bg-[#f0f0ec] file:px-3 file:py-1 file:text-sm file:font-medium"
        />
        <p className="mt-1.5 text-xs text-[#64665f]">
          JPG, PNG, or WebP. Maximum 10 MB per file. You can select multiple images.
        </p>
        {imageError && (
          <p
            role="alert"
            className="mt-2.5 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339]"
          >
            {imageError}
          </p>
        )}
      </div>

      {imagePreviews.length > 0 || hasExistingImages ? (
        <div className="rounded-md border border-[#e8e8e2] bg-[#fafaf8] p-3.5">
          {imagePreviews.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-[#343630]">Image preview</h3>
                <span className="text-xs text-[#64665f]">
                  {imagePreviews.length} {imagePreviews.length === 1 ? "image" : "images"} ready to
                  upload
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
                {imagePreviews.map((item, index) => (
                  <div
                    key={item.id}
                    className="group relative aspect-4/3 overflow-hidden rounded-md border border-[#e0e0da] bg-[#f0f0ec]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.previewUrl}
                      alt={`Selected ${entityLabel.toLowerCase()} preview ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => onRemoveImage(index)}
                      aria-label="Remove image"
                      title="Remove image"
                      className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-md bg-white/95 text-[#a34d42] shadow-sm hover:bg-white"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {hasExistingImages && existingImages && (
            <div className={imagePreviews.length > 0 ? "mt-4 border-t border-[#e8e8e2] pt-3" : ""}>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-[#343630]">Current images</h3>
                <span className="text-xs text-[#64665f]">
                  {existingImages.length} {existingImages.length === 1 ? "image" : "images"}
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
                {existingImages.map((image) => (
                  <div
                    key={image.imageId}
                    className="group relative aspect-4/3 overflow-hidden rounded-md border border-[#e0e0da] bg-[#f0f0ec]"
                  >
                    <ResolvedImage
                      src={image.imageUrl}
                      alt={entityName || entityLabel}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-md border border-dashed border-[#d8d8d1] bg-[#fafaf8] px-4 py-10 text-center text-sm text-[#64665f]">
          No images selected yet. You can upload photos now or continue to the next step.
        </div>
      )}
    </div>
  );
}

export function SpaceAmenitiesField({
  presetAmenities,
  selectedAmenities,
  customAmenityInput,
  error,
  onCustomAmenityInputChange,
  onAddPreset,
  onAddCustom,
  onRemove,
}: {
  presetAmenities: string[];
  selectedAmenities: string[];
  customAmenityInput: string;
  error?: string;
  onCustomAmenityInputChange: (value: string) => void;
  onAddPreset: (amenity: string) => void;
  onAddCustom: () => void;
  onRemove: (amenity: string) => void;
}) {
  return (
    <div className="grid gap-2 text-sm text-[#454741] sm:col-span-2">
      <span className="font-medium text-[#343630]">Amenities</span>
      <div className="flex flex-wrap gap-1.5">
        {presetAmenities.map((amenity) => {
          const alreadyAdded = selectedAmenities.some(
            (item) => item.toLowerCase() === amenity.toLowerCase(),
          );
          return (
            <button
              key={amenity}
              type="button"
              disabled={alreadyAdded}
              onClick={() => onAddPreset(amenity)}
              className="rounded-full border border-[#d8d8d1] bg-[#fafaf8] px-2.5 py-1 text-xs font-medium text-[#454741] transition-colors hover:border-[#39724b] hover:bg-[#eef5f0] hover:text-[#2f603e] disabled:cursor-not-allowed disabled:opacity-45"
            >
              + {amenity}
            </button>
          );
        })}
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          maxLength={100}
          value={customAmenityInput}
          onChange={(event) => onCustomAmenityInputChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              onAddCustom();
            }
          }}
          placeholder="Add custom amenity (e.g. Freight Elevator, Coffee Bar)..."
          className={inputClassName}
        />
        <button
          type="button"
          onClick={onAddCustom}
          disabled={!customAmenityInput.trim()}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-[#39724b] bg-white px-3.5 text-xs font-semibold text-[#39724b] transition-colors hover:bg-[#eef5f0] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus size={14} />
          Add
        </button>
      </div>
      {selectedAmenities.length > 0 && (
        <div className="flex flex-wrap gap-1.5 rounded-md border border-[#e8e8e2] bg-[#fafaf8] p-2.5">
          {selectedAmenities.map((amenity) => (
            <span
              key={amenity}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#c6decb] bg-[#eef5f0] px-2.5 py-1 text-xs font-medium text-[#2f603e]"
            >
              {amenity}
              <button
                type="button"
                onClick={() => onRemove(amenity)}
                aria-label={`Remove ${amenity}`}
                className="rounded-full p-0.5 text-[#39724b] hover:bg-[#dcebe0]"
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
      <FieldError message={error} />
    </div>
  );
}

export function SpaceOperatingHoursField({
  operatingRules,
  error,
  onAddRule,
  onToggleDay,
  onUpdateTime,
  onRemoveRule,
}: {
  operatingRules: OperatingHoursRule[];
  error?: string;
  onAddRule: () => void;
  onToggleDay: (ruleId: string, day: DayKey) => void;
  onUpdateTime: (ruleId: string, field: "startTime" | "endTime", value: string) => void;
  onRemoveRule: (ruleId: string) => void;
}) {
  const operatingHoursPreview = formatOperatingHoursSummary(
    serializeOperatingHoursRules(operatingRules),
  );

  return (
    <div className="grid gap-2 text-sm text-[#454741] sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-[#343630]">
          Operating hours <span className="font-normal text-[#64665f]">(by day group)</span>
        </span>
        <button
          type="button"
          onClick={onAddRule}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-[#39724b] bg-white px-2.5 text-xs font-semibold text-[#39724b] transition-colors hover:bg-[#eef5f0]"
        >
          <Plus size={13} />
          Add schedule rule
        </button>
      </div>

      {operatingRules.length === 0 ? (
        <p className="rounded-md border border-dashed border-[#d8d8d1] bg-[#fafaf8] px-3 py-2.5 text-xs text-[#64665f]">
          No operating hours configured yet. Add a rule (e.g. Mon, Wed, Fri: 09:00 – 18:00) so Bulk
          Generate can create slots per day automatically.
        </p>
      ) : (
        <div className="grid gap-2.5">
          {operatingRules.map((rule) => (
            <div
              key={rule.id}
              className="flex flex-col gap-2.5 rounded-md border border-[#e0e0da] bg-[#fafaf8] p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {OPERATING_DAYS.map((day) => {
                    const selected = rule.days.includes(day.key);
                    const assignedElsewhere =
                      !selected &&
                      operatingRules.some(
                        (other) => other.id !== rule.id && other.days.includes(day.key),
                      );
                    return (
                      <button
                        key={day.key}
                        type="button"
                        onClick={() => onToggleDay(rule.id, day.key)}
                        title={
                          assignedElsewhere
                            ? `Assigned to another rule — click to move ${day.short} here`
                            : `Toggle ${day.short}`
                        }
                        className={`h-7 rounded-full border px-2.5 text-xs font-semibold transition-colors ${
                          selected
                            ? "border-[#39724b] bg-[#39724b] text-white"
                            : assignedElsewhere
                              ? "border-dashed border-[#cfd2c8] bg-white/60 text-[#9a9c95] hover:border-[#39724b] hover:text-[#343630]"
                              : "border-[#d8d8d1] bg-white text-[#454741] hover:border-[#39724b] hover:bg-[#eef5f0]"
                        }`}
                      >
                        {day.short}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveRule(rule.id)}
                  aria-label="Remove schedule rule"
                  title="Remove rule"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#a34d42] hover:bg-[#fbefed]"
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:max-w-xs">
                <label className="grid gap-1 text-xs font-medium text-[#555750]">
                  Open
                  <input
                    type="time"
                    value={rule.startTime}
                    onChange={(event) => onUpdateTime(rule.id, "startTime", event.target.value)}
                    className="h-9 w-full rounded-md border border-[#d8d8d1] bg-white px-2.5 text-xs text-[#343630] outline-none focus:border-[#39724b]"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium text-[#555750]">
                  Close
                  <input
                    type="time"
                    value={rule.endTime}
                    onChange={(event) => onUpdateTime(rule.id, "endTime", event.target.value)}
                    className="h-9 w-full rounded-md border border-[#d8d8d1] bg-white px-2.5 text-xs text-[#343630] outline-none focus:border-[#39724b]"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      )}

      {operatingHoursPreview && (
        <p className="text-xs text-[#555750]">
          Summary: <span className="font-medium text-[#20221f]">{operatingHoursPreview}</span>
        </p>
      )}
      <FieldError message={error} />
    </div>
  );
}
