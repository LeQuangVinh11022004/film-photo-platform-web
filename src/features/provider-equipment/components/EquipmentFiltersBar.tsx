"use client";

import { FileSpreadsheet, Plus } from "lucide-react";
import {
  EQUIPMENT_CATEGORIES,
  FIELD_CLASS_NAME,
} from "@/features/provider-equipment/utils";

export interface EquipmentFiltersBarProps {
  totalItems: number;
  query: string;
  category: string;
  status: string;
  onQueryChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onStatusChange: (value: string) => void;
  onAddClick: () => void;
  onImportClick?: () => void;
  importButtonLabel?: string;
}

export function EquipmentFiltersBar({
  totalItems,
  query,
  category,
  status,
  onQueryChange,
  onCategoryChange,
  onStatusChange,
  onAddClick,
  onImportClick,
  importButtonLabel = "Import Excel",
}: EquipmentFiltersBarProps) {
  return (
    <div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:px-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-[#20221f]">
            Equipment catalogue
          </h2>
          <p className="mt-1 text-sm text-[#777973]">{totalItems} total items</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onImportClick && (
            <button
              type="button"
              onClick={onImportClick}
              className="inline-flex h-9 w-fit items-center gap-1.5 rounded-md border border-[#39724b] bg-white px-3.5 text-sm font-semibold text-[#39724b] transition-colors hover:bg-[#eef6ef]"
            >
              <FileSpreadsheet size={16} />
              {importButtonLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onAddClick}
            className="inline-flex h-9 w-fit items-center gap-2 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white hover:bg-[#2f603e]"
          >
            <Plus size={16} /> Add equipment
          </button>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search name, serial, category, variant..."
          aria-label="Search equipment"
          className={FIELD_CLASS_NAME}
        />
        <select
          value={category}
          onChange={(event) => onCategoryChange(event.target.value)}
          aria-label="Filter by category"
          className={FIELD_CLASS_NAME}
        >
          <option value="">All categories</option>
          {EQUIPMENT_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(event) => onStatusChange(event.target.value)}
          aria-label="Filter by status"
          className={FIELD_CLASS_NAME}
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="INACTIVE">INACTIVE</option>
        </select>
      </div>
    </div>
  );
}
