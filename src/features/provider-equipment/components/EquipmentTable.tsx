"use client";

import { Ban, Calendar, Eye, Pencil, Trash2 } from "lucide-react";
import type { ProviderEquipment } from "@/features/provider-equipment";
import { ResourceThumbnail } from "@/shared/components/ResourceThumbnail";
import {
  formatVndPrice,
  getConditionTone,
  getStatusTone,
} from "@/features/provider-equipment/utils";

export interface EquipmentTableProps {
  items: ProviderEquipment[];
  loading: boolean;
  spaceNameById: Map<string, string>;
  onView: (equipmentId: string) => void;
  onManageAvailability: (item: ProviderEquipment) => void;
  onDeactivate: (item: ProviderEquipment) => void;
  onEdit: (item: ProviderEquipment) => void;
  onDelete: (item: ProviderEquipment) => void;
}

export function EquipmentTable({
  items,
  loading,
  spaceNameById,
  onView,
  onManageAvailability,
  onDeactivate,
  onEdit,
  onDelete,
}: EquipmentTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-220 border-collapse text-left">
        <thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#777973]">
          <tr>
            <th className="px-5 py-3">Equipment</th>
            <th className="px-4 py-3">Space</th>
            <th className="px-4 py-3">Category / Type</th>
            <th className="px-4 py-3">Serial number</th>
            <th className="px-4 py-3">Price</th>
            <th className="px-4 py-3">Condition</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-5 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#eeeeea]">
          {loading ? (
            <tr>
              <td
                colSpan={8}
                className="px-5 py-12 text-center text-sm text-[#777973]"
              >
                Loading equipment…
              </td>
            </tr>
          ) : (
            items.map((item) => (
              <tr
                key={item.equipmentId}
                className="transition-colors hover:bg-[#fcfcfa]"
              >
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <ResourceThumbnail
                      imageUrl={item.imageUrl}
                      name={item.name}
                    />
                    <div>
                      <p className="text-sm font-semibold text-[#292b27]">
                        {item.name}
                      </p>
                      <p
                        className="mt-0.5 font-mono text-xs text-[#777973]"
                        title={item.equipmentId}
                      >
                        #{item.equipmentId.slice(0, 8)}
                      </p>
                      {item.variant && (
                        <p className="mt-0.5 text-xs text-[#777973]">
                          {item.variant}
                        </p>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3.5 text-sm text-[#686a64]">
                  <p className="font-medium text-[#343630]">
                    {spaceNameById.get(item.spaceId) ?? item.spaceId.slice(0, 8)}
                  </p>
                  <p className="text-xs text-[#858680]">{item.spaceType}</p>
                </td>
                <td className="px-4 py-3.5 text-sm text-[#686a64]">
                  <p>{item.category}</p>
                  <p className="text-xs text-[#858680]">{item.equipmentType}</p>
                </td>
                <td className="px-4 py-3.5 font-mono text-xs text-[#343630]">
                  {item.serialNumber || "—"}
                </td>
                <td className="px-4 py-3.5 text-sm text-[#686a64]">
                  {formatVndPrice(item.rentalPrice)}/h
                </td>
                <td className="px-4 py-3.5">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getConditionTone(item.conditionStatus)}`}
                  >
                    {item.conditionStatus}
                  </span>
                </td>
                <td className="px-4 py-3.5">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusTone(item.status)}`}
                  >
                    {item.status}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-right">
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => onView(item.equipmentId)}
                      title="View details"
                      aria-label={`View details for ${item.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#39724b] hover:bg-[#e5f0e8]"
                    >
                      <Eye size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onManageAvailability(item)}
                      title="Manage availability"
                      aria-label={`Manage availability for ${item.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#39724b] hover:bg-[#e5f0e8]"
                    >
                      <Calendar size={15} />
                    </button>
                    {item.status.toUpperCase() === "ACTIVE" && (
                      <button
                        type="button"
                        onClick={() => onDeactivate(item)}
                        title="Set inactive"
                        aria-label={`Set ${item.name} inactive`}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-[#93651e] hover:bg-[#f8edd9]"
                      >
                        <Ban size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onEdit(item)}
                      title="Edit equipment"
                      aria-label={`Edit ${item.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#555750] hover:bg-[#f0f0ec]"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item)}
                      title="Delete equipment"
                      aria-label={`Delete ${item.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#a34d42] hover:bg-[#fbefed]"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </td>
              </tr>
            ))
          )}
          {!loading && items.length === 0 && (
            <tr>
              <td
                colSpan={8}
                className="px-5 py-12 text-center text-sm text-[#777973]"
              >
                No equipment found for these filters.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
