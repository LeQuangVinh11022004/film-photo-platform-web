"use client";

import { Pencil, X } from "lucide-react";
import type { ProviderMaintenance } from "@/features/provider-maintenance";
import { formatDisplayDateTime } from "@/shared/utils/scheduleTimezone";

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
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#777973]">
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
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#777973] hover:bg-[#f0f0ec]">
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
              <dt className="text-[#777973]">{label}</dt>
              <dd className="text-right font-medium text-[#343630]">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => onEdit(maintenance)}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-[#39724b] px-3 text-sm font-semibold text-white hover:bg-[#2f603e]">
            <Pencil size={15} /> Edit
          </button>
        </div>
      </section>
    </div>
  );
}
