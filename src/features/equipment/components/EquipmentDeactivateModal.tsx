"use client";

import { useState, type FormEvent } from "react";
import { Ban, X } from "lucide-react";
import type {
  ProviderEquipment,
  ProviderEquipmentConditionStatus,
} from "@/features/equipment";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { optionalText, validationMessage, addError } from "@/shared/utils/validation";

export type DeactivateEquipmentCondition = "NEEDS_REPAIR" | "DAMAGED";

type EquipmentDeactivateModalProps = {
  equipment: ProviderEquipment;
  submitting?: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: (data: {
    conditionStatus: DeactivateEquipmentCondition;
    statusNote: string | null;
  }) => void;
};

const conditionOptions: {
  value: DeactivateEquipmentCondition;
  label: string;
}[] = [
  { value: "NEEDS_REPAIR", label: "Needs Repair (NEEDS_REPAIR)" },
  { value: "DAMAGED", label: "Damaged (DAMAGED)" },
];

const fieldClassName =
  "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none transition-colors focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

export function EquipmentDeactivateModal({
  equipment,
  submitting = false,
  error,
  onClose,
  onConfirm,
}: EquipmentDeactivateModalProps) {
  const [conditionStatus, setConditionStatus] =
    useState<DeactivateEquipmentCondition>("NEEDS_REPAIR");
  const [statusNote, setStatusNote] = useState(equipment.statusNote ?? "");
  const [formError, setFormError] = useState("");
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const initialNote = equipment.statusNote ?? "";
  const hasUnsavedChanges =
    conditionStatus !== "NEEDS_REPAIR" || statusNote !== initialNote;

  const handleBackdropClose = () => {
    if (submitting) return;
    if (hasUnsavedChanges) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");

    const errors: Record<string, string> = {};
    const validConditions: ProviderEquipmentConditionStatus[] = [
      "NEEDS_REPAIR",
      "DAMAGED",
    ];
    if (!validConditions.includes(conditionStatus)) {
      addError(errors, "conditionStatus", "Select a valid condition status.");
    }
    addError(errors, "statusNote", optionalText(statusNote, "Status / Maintenance note", 1000));

    const validationError = validationMessage(errors);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    onConfirm({
      conditionStatus,
      statusNote: statusNote.trim() || null,
    });
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/40 p-4"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            handleBackdropClose();
          }
        }}>
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="deactivate-equipment-title"
          className="my-auto w-full max-w-md rounded-lg border border-[#e0e0da] bg-white shadow-xl"
          onMouseDown={(event) => event.stopPropagation()}>
          <header className="flex items-start justify-between gap-4 border-b border-[#eeeeea] px-5 py-4">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#fbefed] text-[#a34d42]">
                <Ban size={18} />
              </span>
              <div>
                <h2
                  id="deactivate-equipment-title"
                  className="text-base font-semibold text-[#20221f]">
                  Set equipment inactive
                </h2>
                <p className="mt-0.5 text-sm text-[#686a64]">
                  {equipment.name}{" "}
                  <span className="font-mono text-xs text-[#858680]">
                    #{equipment.equipmentId.slice(0, 8)}
                  </span>
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              aria-label="Close modal"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#777973] hover:bg-[#f0f0ec] disabled:opacity-50">
              <X size={17} />
            </button>
          </header>

          <form onSubmit={handleSubmit} className="grid gap-4 p-5">
            {(error || formError) && (
              <p
                role="alert"
                className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339]">
                {error || formError}
              </p>
            )}

            <p className="rounded-md border border-[#e8e8e2] bg-[#fafaf8] px-3 py-2 text-xs text-[#555750]">
              This will change the equipment status from{" "}
              <strong className="text-[#39724b]">ACTIVE</strong> to{" "}
              <strong className="text-[#a34d42]">INACTIVE</strong>.
            </p>

            <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
              Condition status
              <select
                required
                value={conditionStatus}
                onChange={(event) =>
                  setConditionStatus(
                    event.target.value as DeactivateEquipmentCondition,
                  )
                }
                className={fieldClassName}>
                {conditionOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
              Status / Maintenance note (optional)
              <textarea
                rows={3}
                maxLength={1000}
                value={statusNote}
                onChange={(event) => setStatusNote(event.target.value)}
                placeholder="Reason for deactivating or maintenance note..."
                className="min-h-20 w-full resize-y rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm text-[#343630] outline-none transition-colors focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15"
              />
            </label>

            <div className="flex justify-end gap-2 border-t border-[#eeeeea] pt-4">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="h-9 rounded-md border border-[#d8d8d1] bg-white px-4 text-sm font-medium text-[#555750] hover:bg-[#f5f5f1] disabled:opacity-50">
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-9 rounded-md bg-[#a34d42] px-4 text-sm font-semibold text-white hover:bg-[#883c33] disabled:cursor-wait disabled:opacity-60">
                {submitting ? "Updating…" : "Set Inactive"}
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
