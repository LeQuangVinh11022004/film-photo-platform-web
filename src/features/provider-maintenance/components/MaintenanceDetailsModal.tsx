"use client";

import { Pencil, X } from "lucide-react";
import type { ProviderMaintenance } from "@/features/provider-maintenance";
import { formatDisplayDateTime } from "@/shared/utils/scheduleTimezone";
import { Button, ModalActions } from "@/shared/components/Button";

type MaintenanceDetailsModalProps = {
  maintenance: ProviderMaintenance;
  onClose: () => void;
  onEdit: (item: ProviderMaintenance) => void;
};

function formatPrice(value: number | null) {
  if (value == null) return "—";
  return `${value.toLocaleString("vi-VN")} VND`;
}

export function MaintenanceDetailsModal({
  maintenance,
  onClose,
  onEdit,
}: MaintenanceDetailsModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="maintenance-detail-title"
        className="w-full max-w-lg rounded-lg border border-[#e0e0da] bg-white p-6 shadow-xl"
        onMouseDown={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#64665f]">
              {maintenance.maintenanceId}
            </p>
            <h2
              id="maintenance-detail-title"
              className="mt-1 text-xl font-semibold text-[#20221f]">
              {maintenance.resourceName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close maintenance details"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]">
            <X size={18} />
          </button>
        </div>
        <dl className="mt-5 divide-y divide-[#eeeeea] text-sm">
          {[
            ["Resource Type", maintenance.resourceType],
            ["Status", maintenance.status],
            ["Scheduled Date", formatDisplayDateTime(maintenance.maintenanceDate)],
            [
              "Completed At",
              maintenance.completedAt
                ? formatDisplayDateTime(maintenance.completedAt)
                : "—",
            ],
            ["Cost", formatPrice(maintenance.cost)],
            ["Description", maintenance.description],
            ["Repair Note", maintenance.repairNote || "—"],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#64665f]">{label}</dt>
              <dd className="text-right font-medium text-[#343630]">{value}</dd>
            </div>
          ))}
        </dl>
        <ModalActions className="mt-5">
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button type="button" variant="primary" onClick={() => onEdit(maintenance)}>
            <Pencil size={15} /> Edit
          </Button>
        </ModalActions>
      </section>
    </div>
  );
}
