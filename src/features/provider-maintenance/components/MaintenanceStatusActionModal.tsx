"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Play, X, XCircle } from "lucide-react";
import type { ProviderMaintenance } from "@/features/provider-maintenance";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { addError, optionalText, validationMessage } from "@/shared/utils/validation";

export type MaintenanceStatusAction = "start" | "complete" | "cancel";

type MaintenanceStatusActionModalProps = {
  maintenance: ProviderMaintenance;
  action: MaintenanceStatusAction;
  submitting?: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: (repairNote: string | null) => void;
};

export function MaintenanceStatusActionModal({
  maintenance,
  action,
  submitting = false,
  error,
  onClose,
  onConfirm,
}: MaintenanceStatusActionModalProps) {
  const initialNote = maintenance.repairNote ?? "";
  const [repairNote, setRepairNote] = useState(initialNote);
  const [formError, setFormError] = useState("");
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const isStart = action === "start";
  const isComplete = action === "complete";
  const isEquipment = Boolean(maintenance.equipmentId);
  const hasUnsavedChanges = !isStart && repairNote !== initialNote;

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

    if (!isStart) {
      const errors: Record<string, string> = {};
      addError(errors, "repairNote", optionalText(repairNote, "Repair note", 4000));
      const validationError = validationMessage(errors);
      if (validationError) {
        setFormError(validationError);
        return;
      }
      onConfirm(repairNote.trim() || null);
      return;
    }

    onConfirm(maintenance.repairNote ?? null);
  };

  const title = isStart
    ? "Start maintenance?"
    : isComplete
      ? "Complete maintenance"
      : "Cancel maintenance";

  const resourceLabel = isEquipment ? "equipment" : "space";

  const description = isStart
    ? `This will set the maintenance status to IN_PROGRESS and update the ${resourceLabel} condition status to UNDER_MAINTENANCE.`
    : isComplete
      ? `Mark this maintenance as COMPLETED. The ${resourceLabel} will be restored to ACTIVE with condition GOOD.`
      : `Cancel this maintenance record. The ${resourceLabel} will be restored to ACTIVE with condition GOOD.`;

  const confirmLabel = isStart
    ? "Start maintenance"
    : isComplete
      ? "Mark completed"
      : "Cancel maintenance";

  const iconTone = isStart
    ? "bg-[#f8edd9] text-[#93651e]"
    : isComplete
      ? "bg-[#e5f0e8] text-[#39724b]"
      : "bg-[#fbefed] text-[#a34d42]";

  const confirmButtonTone = isStart
    ? "bg-[#93651e] hover:bg-[#7b5318]"
    : isComplete
      ? "bg-[#39724b] hover:bg-[#2f603e]"
      : "bg-[#a34d42] hover:bg-[#883c33]";

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/45 p-4"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            handleBackdropClose();
          }
        }}>
        <section
          role={isStart ? "alertdialog" : "dialog"}
          aria-modal="true"
          aria-labelledby="maintenance-status-action-title"
          className="my-auto w-full max-w-md rounded-lg border border-[#e0e0da] bg-white shadow-xl"
          onMouseDown={(event) => event.stopPropagation()}>
          <header className="flex items-start justify-between gap-4 border-b border-[#eeeeea] px-5 py-4">
            <div className="flex items-start gap-3">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${iconTone}`}>
                {isStart ? (
                  <Play size={18} />
                ) : isComplete ? (
                  <CheckCircle2 size={18} />
                ) : (
                  <XCircle size={18} />
                )}
              </span>
              <div>
                <h2
                  id="maintenance-status-action-title"
                  className="text-base font-semibold text-[#20221f]">
                  {title}
                </h2>
                <p className="mt-0.5 text-sm text-[#686a64]">
                  {maintenance.resourceName}{" "}
                  <span className="font-mono text-xs text-[#858680]">
                    #{maintenance.maintenanceId.slice(0, 8)}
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

            <p className="text-sm leading-5 text-[#555750]">{description}</p>

            {!isStart && (
              <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
                Repair Note
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={repairNote}
                  onChange={(event) => setRepairNote(event.target.value)}
                  placeholder={
                    isComplete
                      ? "Summarize repair work performed..."
                      : "Reason for cancelling maintenance..."
                  }
                  className="min-h-20 w-full resize-y rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm text-[#343630] outline-none transition-colors focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15"
                />
              </label>
            )}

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
                className={`h-9 rounded-md px-4 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60 ${confirmButtonTone}`}>
                {submitting ? "Updating…" : confirmLabel}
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
