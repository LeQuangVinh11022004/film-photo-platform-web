"use client";

import { AlertTriangle, Eye, PackagePlus, Pencil, Trash2 } from "lucide-react";
import type { ProviderChemical } from "@/features/provider-chemical";
import { ResourceThumbnail } from "@/shared/components/ResourceThumbnail";
import {
  formatVndPrice,
  getChemicalStatusTone,
} from "@/features/provider-chemical/utils";
import { formatDisplayDate } from "@/shared/utils/scheduleTimezone";

export interface ChemicalTableProps {
  items: ProviderChemical[];
  loading: boolean;
  onView: (chemicalId: string) => void;
  onAdjustStock: (item: ProviderChemical) => void;
  onEdit: (item: ProviderChemical) => void;
  onDelete: (item: ProviderChemical) => void;
}

export function ChemicalTable({
  items,
  loading,
  onView,
  onAdjustStock,
  onEdit,
  onDelete,
}: ChemicalTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-200 border-collapse text-left">
        <thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#777973]">
          <tr>
            <th className="px-5 py-3">Chemical</th>
            <th className="px-4 py-3">Type / Brand</th>
            <th className="px-4 py-3">Stock</th>
            <th className="px-4 py-3">Min Stock</th>
            <th className="px-4 py-3">Selling Price</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-5 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#eeeeea]">
          {loading ? (
            <tr>
              <td
                colSpan={7}
                className="px-5 py-12 text-center text-sm text-[#777973]"
              >
                Loading chemicals…
              </td>
            </tr>
          ) : (
            items.map((item) => (
              <tr
                key={item.chemicalId}
                className="transition-colors hover:bg-[#fcfcfa]"
              >
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <ResourceThumbnail
                      imageUrl={item.imageUrl}
                      name={item.name}
                      kind="chemical"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-[#292b27]">
                          {item.name}
                        </p>
                        {item.isLowStock && (
                          <span
                            title="Low stock warning"
                            className="inline-flex items-center gap-1 rounded-full bg-[#f5e4e1] px-2 py-0.5 text-[11px] font-semibold text-[#a34d42]"
                          >
                            <AlertTriangle size={12} /> Low stock
                          </span>
                        )}
                      </div>
                      <p
                        className="mt-0.5 font-mono text-xs text-[#777973]"
                        title={item.chemicalId}
                      >
                        #{item.chemicalId.slice(0, 8)}
                      </p>
                      {item.expiresOn && (
                        <p className="mt-0.5 text-xs text-[#777973]">
                          Exp: {formatDisplayDate(item.expiresOn)}
                        </p>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3.5 text-sm text-[#686a64]">
                  <p>{item.chemicalType}</p>
                  <p className="text-xs text-[#858680]">{item.brand || "—"}</p>
                </td>
                <td className="px-4 py-3.5 text-sm font-semibold text-[#20221f]">
                  <p>
                    {item.usableStockQuantity ?? item.stockQuantity}{" "}
                    {item.stockUnit}
                  </p>
                  {item.usableStockQuantity !== undefined &&
                    item.usableStockQuantity !== item.stockQuantity && (
                      <p className="text-xs font-normal text-[#858680]">
                        Total: {item.stockQuantity} {item.stockUnit}
                      </p>
                    )}
                </td>
                <td className="px-4 py-3.5 text-sm text-[#686a64]">
                  {item.minimumStock} {item.stockUnit}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-sm text-[#686a64]">
                  {formatVndPrice(item.unitSellingPrice)}
                </td>
                <td className="px-4 py-3.5">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getChemicalStatusTone(item.status)}`}
                  >
                    {item.status}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-right">
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => onView(item.chemicalId)}
                      title="View details"
                      aria-label={`View details for ${item.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#39724b] hover:bg-[#e5f0e8]"
                    >
                      <Eye size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onAdjustStock(item)}
                      title="Adjust stock"
                      aria-label={`Adjust stock for ${item.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#39724b] hover:bg-[#e5f0e8]"
                    >
                      <PackagePlus size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(item)}
                      title="Edit chemical"
                      aria-label={`Edit ${item.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#555750] hover:bg-[#f0f0ec]"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item)}
                      title="Delete chemical"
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
                colSpan={7}
                className="px-5 py-12 text-center text-sm text-[#777973]"
              >
                No darkroom chemicals found for these filters.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
