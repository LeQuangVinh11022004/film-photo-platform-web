"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button, ModalActions } from "@/shared/components/Button";
import type {
  ProviderChemical,
  ProviderChemicalMovementType,
  ProviderChemicalStockAdjustmentRequest,
} from "@/features/provider-chemical";
import {
  addError,
  dateError,
  numberError,
  optionalText,
  validationMessage,
} from "@/shared/utils/validation";

const fieldClassName =
  "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

export type StockAdjustmentFormValues = {
  movementType: ProviderChemicalMovementType;
  quantityDelta: string;
  unitCost: string;
  expiresOn: string;
  batchNumber: string;
  openedShelfLifeDays: string;
  supplierOrReference: string;
  note: string;
};

type Props = {
  chemical: ProviderChemical | null;
  values: StockAdjustmentFormValues;
  error?: string;
  submitting: boolean;
  onChange: (values: StockAdjustmentFormValues) => void;
  onClose: () => void;
  onSubmit: (payload: ProviderChemicalStockAdjustmentRequest) => void;
};

export function ChemicalStockAdjustmentModal({
  chemical,
  values,
  error,
  submitting,
  onChange,
  onClose,
  onSubmit,
}: Props) {
  const [formError, setFormError] = useState("");

  if (!chemical) return null;

  const set = <K extends keyof StockAdjustmentFormValues>(
    key: K,
    value: StockAdjustmentFormValues[K],
  ) => onChange({ ...values, [key]: value });

  const rawDelta = Number(values.quantityDelta);
  const effectiveDelta =
    (values.movementType === "CONSUMPTION" || values.movementType === "WASTE") &&
    rawDelta > 0
      ? -rawDelta
      : rawDelta;
  const isAddingStock = Number.isFinite(effectiveDelta) && effectiveDelta > 0;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    const errors: Record<string, string> = {};
    addError(
      errors,
      "movementType",
      ["PURCHASE", "CONSUMPTION", "ADJUSTMENT", "WASTE"].includes(values.movementType)
        ? ""
        : "Select a valid movement type.",
    );
    addError(
      errors,
      "quantityDelta",
      numberError(values.quantityDelta, "Quantity delta", {
        required: true,
        min: -999999999.999,
        max: 999999999.999,
      }),
    );
    if (effectiveDelta === 0) {
      addError(errors, "quantityDelta", "Quantity delta cannot be zero.");
    }
    if (values.movementType === "PURCHASE" && rawDelta < 0) {
      addError(errors, "quantityDelta", "PURCHASE movement quantity must be positive.");
    }
    addError(
      errors,
      "unitCost",
      numberError(values.unitCost, "Unit cost", { min: 0, max: 9999999999.99 }),
    );
    const todayUtc = new Date().toISOString().slice(0, 10);
    if (isAddingStock) {
      if (!values.expiresOn.trim()) {
        addError(
          errors,
          "expiresOn",
          "An unexpired expiry date is required when adding stock.",
        );
      } else if (values.expiresOn.trim() < todayUtc) {
        addError(errors, "expiresOn", "Expiry date cannot be in the past.");
      } else {
        addError(errors, "expiresOn", dateError(values.expiresOn, "Expiry date"));
      }
    }
    if (values.openedShelfLifeDays.trim() !== "") {
      addError(
        errors,
        "openedShelfLifeDays",
        numberError(values.openedShelfLifeDays, "Opened shelf life (days)", {
          min: 1,
          max: 3650,
          integer: true,
        }),
      );
    }
    addError(errors, "batchNumber", optionalText(values.batchNumber, "Lot / batch number", 50));
    addError(
      errors,
      "supplierOrReference",
      optionalText(values.supplierOrReference, "Supplier or reference", 255),
    );
    addError(errors, "note", optionalText(values.note, "Note", 1000));

    const validationError = validationMessage(errors);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    onSubmit({
      movementType: values.movementType,
      quantityDelta: effectiveDelta,
      unitCost: values.unitCost.trim() === "" ? null : Number(values.unitCost),
      expiresOn: isAddingStock ? values.expiresOn.trim() : null,
      batchNumber: isAddingStock && values.batchNumber.trim() ? values.batchNumber.trim() : null,
      openedShelfLifeDays:
        isAddingStock && values.openedShelfLifeDays.trim()
          ? Number.parseInt(values.openedShelfLifeDays, 10)
          : null,
      supplierOrReference: values.supplierOrReference.trim() || null,
      note: values.note.trim() || null,
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/35 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="stock-adjust-title"
        className="my-auto w-full max-w-md rounded-lg border border-[#e0e0da] bg-white shadow-xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#eeeeea] px-6 py-4">
          <div>
            <h2 id="stock-adjust-title" className="text-lg font-semibold text-[#20221f]">
              Adjust stock
            </h2>
            <p className="text-xs text-[#64665f]">
              {chemical.name} (Usable:{" "}
              {chemical.usableStockQuantity ?? chemical.stockQuantity} / Total:{" "}
              {chemical.stockQuantity} {chemical.stockUnit})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-3.5 p-6">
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

          <label className="grid gap-1 text-sm font-medium text-[#343630]">
            Movement type
            <select
              value={values.movementType}
              onChange={(e) =>
                set("movementType", e.target.value as ProviderChemicalMovementType)
              }
              className={fieldClassName}
            >
              <option value="PURCHASE">PURCHASE (+ restock lot)</option>
              <option value="CONSUMPTION">CONSUMPTION (- usage FEFO)</option>
              <option value="ADJUSTMENT">ADJUSTMENT (+/- delta)</option>
              <option value="WASTE">WASTE (- expired/spilled)</option>
            </select>
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-medium text-[#343630]">
              Quantity ({chemical.stockUnit})
              <input
                type="number"
                required
                step="0.001"
                value={values.quantityDelta}
                onChange={(e) => set("quantityDelta", e.target.value)}
                className={fieldClassName}
              />
            </label>

            <label className="grid gap-1 text-sm font-medium text-[#343630]">
              Unit cost (VND)
              <input
                type="number"
                min={0}
                step="0.01"
                value={values.unitCost}
                onChange={(e) => set("unitCost", e.target.value)}
                className={fieldClassName}
              />
            </label>
          </div>

          {isAddingStock && (
            <div className="grid gap-3 rounded-lg border border-[#e8e8e2] bg-[#fafaf8] p-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-medium text-[#343630]">
                <span>
                  Expiry date <span className="text-[#a34d42]">*</span>
                </span>
                <input
                  type="date"
                  required
                  value={values.expiresOn}
                  onChange={(e) => set("expiresOn", e.target.value)}
                  className={fieldClassName}
                />
              </label>

              <label className="grid gap-1 text-xs font-medium text-[#343630]">
                Lot / batch code (optional)
                <input
                  maxLength={50}
                  value={values.batchNumber}
                  onChange={(e) => set("batchNumber", e.target.value)}
                  placeholder="Auto-generated if blank"
                  className={`${fieldClassName} font-mono uppercase`}
                />
              </label>

              <label className="grid gap-1 text-xs font-medium text-[#343630] sm:col-span-2">
                Opened shelf life in days (optional, 1–3650)
                <input
                  type="number"
                  min={1}
                  max={3650}
                  step={1}
                  value={values.openedShelfLifeDays}
                  onChange={(e) => set("openedShelfLifeDays", e.target.value)}
                  placeholder="e.g. 90 days after bottle is unsealed"
                  className={fieldClassName}
                />
              </label>
            </div>
          )}

          <label className="grid gap-1 text-sm font-medium text-[#343630]">
            Supplier or reference (optional)
            <input
              maxLength={255}
              value={values.supplierOrReference}
              onChange={(e) => set("supplierOrReference", e.target.value)}
              placeholder="e.g. Saigon Analog Chemistry Supply"
              className={fieldClassName}
            />
          </label>

          <label className="grid gap-1 text-sm font-medium text-[#343630]">
            Note (optional)
            <input
              maxLength={1000}
              value={values.note}
              onChange={(e) => set("note", e.target.value)}
              placeholder="Reason for stock movement"
              className={fieldClassName}
            />
          </label>

          <ModalActions>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? "Saving…" : "Record movement"}
            </Button>
          </ModalActions>
        </form>
      </section>
    </div>
  );
}
