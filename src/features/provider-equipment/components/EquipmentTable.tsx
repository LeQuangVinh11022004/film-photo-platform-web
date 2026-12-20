"use client";

import { Calendar, Eye, Pencil, Trash2 } from "lucide-react";
import type { ProviderEquipment } from "@/features/provider-equipment";
import { ResourceThumbnail } from "@/shared/components/ResourceThumbnail";
import { formatVndPrice } from "@/features/provider-equipment/utils";

export interface GroupedEquipmentRow {
  item: ProviderEquipment;
  quantity: number;
}

export interface EquipmentTableProps {
  rows: GroupedEquipmentRow[];
  loading: boolean;
  onView: (equipmentId: string) => void;
  onManageAvailability: (item: ProviderEquipment) => void;
  onEdit: (item: ProviderEquipment) => void;
  onDelete: (item: ProviderEquipment) => void;
}

export function EquipmentTable({
  rows,
  loading,
  onView,
  onManageAvailability,
  onEdit,
  onDelete,
}: EquipmentTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-170 border-collapse text-left">
        <thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#777973]">
          <tr>
            <th className="px-5 py-3">Equipment</th>
            <th className="px-4 py-3">Category / Type</th>
            <th className="px-4 py-3">Quantity</th>
            <th className="px-4 py-3">Rental Price</th>
            <th className="px-5 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#eeeeea]">
          {loading ? (
            <tr>
              <td
                colSpan={5}
                className="px-5 py-12 text-center text-sm text-[#777973]"
              >
                Loading equipment…
              </td>
            </tr>
          ) : (
            rows.map(({ item, quantity }) => (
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
                  <p>{item.category}</p>
                  <p className="text-xs text-[#858680]">{item.equipmentType}</p>
                </td>
                <td className="px-4 py-3.5 text-sm font-medium text-[#343630]">
                  {quantity} {quantity === 1 ? "unit" : "units"}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-sm text-[#686a64]">
                  {formatVndPrice(item.rentalPrice)}/h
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
          {!loading && rows.length === 0 && (
            <tr>
              <td
                colSpan={5}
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
