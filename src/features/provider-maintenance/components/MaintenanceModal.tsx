"use client";

import { useMemo, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import type {
  ProviderMaintenance,
  ProviderMaintenanceResourceType,
  ProviderMaintenanceStatus,
} from "@/features/provider-maintenance";
import type { ProviderSpace } from "@/features/provider-space";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";

export type MaintenanceFormValues = {
  resourceType: ProviderMaintenanceResourceType;
  resourceId: string;
  maintenanceDate: string;
  completedAt: string;
  description: string;
  repairNote: string;
  status: ProviderMaintenanceStatus;
  cost: string;
};

type MaintenanceModalProps = {
  open: boolean;
  maintenance: ProviderMaintenance | null;
  values: MaintenanceFormValues;
  studios: ProviderSpace[];
  darkrooms: ProviderSpace[];
  busyResourceIds?: Set<string>;
  error?: string;
  submitting: boolean;
  getDefaultResourceForType: (type: ProviderMaintenanceResourceType) => string;
  onChange: (values: MaintenanceFormValues) => void;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

const fieldClassName =
  "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

export function MaintenanceModal({
  open,
  maintenance,
  values,
  studios,
  darkrooms,
  busyResourceIds,
  error,
  submitting,
  getDefaultResourceForType,
  onChange,
  onClose,
  onSubmit,
}: MaintenanceModalProps) {
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [initialValues] = useState<MaintenanceFormValues>(() => ({ ...values }));

  const inactiveStudios = useMemo(
    () =>
      studios.filter(
        (s) =>
          s.status.toUpperCase() === "INACTIVE" &&
          !busyResourceIds?.has(s.spaceId),
      ),
    [studios, busyResourceIds],
  );
  const inactiveDarkrooms = useMemo(
    () =>
      darkrooms.filter(
        (d) =>
          d.status.toUpperCase() === "INACTIVE" &&
          !busyResourceIds?.has(d.spaceId),
      ),
    [darkrooms, busyResourceIds],
  );

  const hasUnsavedChanges = useMemo(
    () =>
      values.resourceType !== initialValues.resourceType ||
      values.resourceId !== initialValues.resourceId ||
      values.maintenanceDate !== initialValues.maintenanceDate ||
      values.completedAt !== initialValues.completedAt ||
      values.description !== initialValues.description ||
      values.repairNote !== initialValues.repairNote ||
      values.cost !== initialValues.cost,
    [values, initialValues],
  );

  if (!open) return null;

  const isEditMode = Boolean(maintenance);

  const handleBackdropClose = () => {
    if (submitting) return;
    if (hasUnsavedChanges) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  };

  const currentInactiveResourcesCount =
    values.resourceType === "DARKROOM"
      ? inactiveDarkrooms.length
      : inactiveStudios.length;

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
          aria-labelledby="maintenance-form-title"
          className="my-auto w-full max-w-xl rounded-lg border border-[#e0e0da] bg-white shadow-xl"
          onMouseDown={(event) => event.stopPropagation()}>
          <div className="flex items-center justify-between border-b border-[#e8e8e2] px-5 py-4">
            <h2
              id="maintenance-form-title"
              className="text-lg font-semibold text-[#20221f]">
              {isEditMode ? "Edit maintenance log" : "Schedule maintenance"}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close form"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[#686a64] hover:bg-[#f0f0ec]">
              <X size={18} />
            </button>
          </div>
          <form onSubmit={onSubmit} className="grid gap-4 p-5 sm:grid-cols-2">
            {/* Row 1 (Create): Target Type | Target Resource (INACTIVE only) */}
            {!isEditMode && (
              <>
                <label className="grid gap-1.5 text-sm font-medium text-[#454741]">
                  Target Type
                  <select
                    value={values.resourceType}
                    onChange={(event) => {
                      const nextType = event.target
                        .value as ProviderMaintenanceResourceType;
                      onChange({
                        ...values,
                        resourceType: nextType,
                        resourceId: getDefaultResourceForType(nextType),
                      });
                    }}
                    className={fieldClassName}>
                    <option value="STUDIO">Studio</option>
                    <option value="DARKROOM">Darkroom</option>
                  </select>
                </label>
                <label className="grid gap-1.5 text-sm font-medium text-[#454741]">
                  Target Resource
                  <select
                    required
                    value={values.resourceId}
                    onChange={(event) =>
                      onChange({
                        ...values,
                        resourceId: event.target.value,
                      })
                    }
                    className={fieldClassName}>
                    <option value="" disabled>
                      {currentInactiveResourcesCount === 0
                        ? "No inactive resources available"
                        : "Select inactive resource"}
                    </option>
                    {values.resourceType === "STUDIO" &&
                      inactiveStudios.map((s) => (
                        <option key={s.spaceId} value={s.spaceId}>
                          {s.name}
                        </option>
                      ))}
                    {values.resourceType === "DARKROOM" &&
                      inactiveDarkrooms.map((d) => (
                        <option key={d.spaceId} value={d.spaceId}>
                          {d.name}
                        </option>
                      ))}
                  </select>
                </label>
                {currentInactiveResourcesCount === 0 && (
                  <p className="rounded-md border border-[#ead9b7] bg-[#fbf6ea] px-3 py-2 text-xs text-[#7d5a17] sm:col-span-2">
                    Only <strong>INACTIVE</strong> resources without an active (<strong>SCHEDULED</strong> or <strong>IN_PROGRESS</strong>) maintenance log can be scheduled.
                  </p>
                )}
              </>
            )}

            {/* Maintenance Date | Cost */}
            <label className="grid gap-1.5 text-sm font-medium text-[#454741]">
              Maintenance Date
              <input
                required
                type="datetime-local"
                value={values.maintenanceDate}
                onChange={(event) =>
                  onChange({
                    ...values,
                    maintenanceDate: event.target.value,
                  })
                }
                className={fieldClassName}
              />
            </label>

            <label className="grid gap-1.5 text-sm font-medium text-[#454741]">
              Cost (VND, optional)
              <input
                type="number"
                min="0"
                step="1000"
                value={values.cost}
                onChange={(event) =>
                  onChange({
                    ...values,
                    cost: event.target.value,
                  })
                }
                placeholder="e.g. 500000"
                className={fieldClassName}
              />
            </label>

            {/* Description */}
            <label className="grid gap-1.5 text-sm font-medium text-[#454741] sm:col-span-2">
              Description
              <textarea
                required
                rows={2}
                maxLength={1000}
                value={values.description}
                onChange={(event) =>
                  onChange({
                    ...values,
                    description: event.target.value,
                  })
                }
                placeholder="Describe the maintenance work needed..."
                className="rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15"
              />
            </label>

            {/* Repair Note */}
            <label className="grid gap-1.5 text-sm font-medium text-[#454741] sm:col-span-2">
              Repair Note (optional)
              <textarea
                rows={2}
                maxLength={1000}
                value={values.repairNote}
                onChange={(event) =>
                  onChange({
                    ...values,
                    repairNote: event.target.value,
                  })
                }
                placeholder="Additional repair notes or parts replaced..."
                className="rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15"
              />
            </label>

            {error && (
              <p role="alert" className="text-sm text-[#a34d42] sm:col-span-2">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2 border-t border-[#eeeeea] pt-4 sm:col-span-2">
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-md border border-[#d8d8d1] px-4 text-sm font-semibold text-[#454741] hover:bg-[#f7f7f3]">
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || (!isEditMode && !values.resourceId)}
                className="h-10 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white hover:bg-[#2f603e] disabled:opacity-60">
                {submitting
                  ? "Saving…"
                  : isEditMode
                    ? "Save changes"
                    : "Schedule maintenance"}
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
