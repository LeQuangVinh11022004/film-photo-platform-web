"use client";

import { Plus } from "lucide-react";
import type { ProviderSpace } from "@/features/provider-space";
import {
  EQUIPMENT_CATEGORIES,
  FIELD_CLASS_NAME,
} from "@/features/provider-equipment/utils";

export interface EquipmentFiltersBarProps {
  totalItems: number;
  query: string;
  spaceId: string;
  category: string;
  status: string;
  spaces: ProviderSpace[];
  onQueryChange: (value: string) => void;
  onSpaceChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onStatusChange: (value: string) => void;
  onAddClick: () => void;
}

export function EquipmentFiltersBar({
  totalItems,
  query,
  spaceId,
  category,
  status,
  spaces,
  onQueryChange,
  onSpaceChange,
  onCategoryChange,
  onStatusChange,
  onAddClick,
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
        <button
          type="button"
          onClick={onAddClick}
          className="inline-flex h-9 w-fit items-center gap-2 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white hover:bg-[#2f603e]"
        >
          <Plus size={16} /> Add equipment
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search name, category, variant..."
          aria-label="Search equipment"
          className={FIELD_CLASS_NAME}
        />
        <select
          value={spaceId}
          onChange={(event) => onSpaceChange(event.target.value)}
          aria-label="Filter by space"
          className={FIELD_CLASS_NAME}
        >
          <option value="">All spaces</option>
          {spaces.map((space) => (
            <option key={space.spaceId} value={space.spaceId}>
              {space.name} ({space.type})
            </option>
          ))}
        </select>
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
