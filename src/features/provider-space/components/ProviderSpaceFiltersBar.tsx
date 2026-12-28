"use client";

import { FileSpreadsheet } from "lucide-react";
import { Pagination } from "@/shared/components/Pagination";

const FIELD_CLASS_NAME =
  "h-10 rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

export interface ProviderSpaceFiltersBarProps {
  idPrefix: string;
  heading: string;
  pluralLabel: string;
  addButtonLabel: string;
  totalItems: number;
  currentPage: number;
  pageSize: number;
  query: string;
  status: string;
  onPageChange: (page: number) => void;
  onAddClick: () => void;
  onImportClick?: () => void;
  importButtonLabel?: string;
  onQueryChange: (value: string) => void;
  onStatusChange: (value: string) => void;
}

export function ProviderSpaceFiltersBar({
  idPrefix,
  heading,
  pluralLabel,
  addButtonLabel,
  totalItems,
  currentPage,
  pageSize,
  query,
  status,
  onPageChange,
  onAddClick,
  onImportClick,
  importButtonLabel = "Import Excel",
  onQueryChange,
  onStatusChange,
}: ProviderSpaceFiltersBarProps) {
  return (
    <div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:px-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-[#20221f]">{heading}</h2>
          <p className="mt-1 text-sm text-[#777973]">
            {totalItems} {pluralLabel} in your catalogue
          </p>
        </div>
        <Pagination
          currentPage={currentPage}
          totalItems={totalItems}
          itemsPerPage={pageSize}
          onPageChange={onPageChange}
        />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAddClick}
            className="h-9 w-fit shrink-0 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#2f603e]"
          >
            {addButtonLabel}
          </button>
          {onImportClick && (
            <button
              type="button"
              onClick={onImportClick}
              className="inline-flex h-9 w-fit shrink-0 items-center gap-1.5 rounded-md border border-[#39724b] bg-white px-3.5 text-sm font-semibold text-[#39724b] transition-colors hover:bg-[#eef6ef]"
            >
              <FileSpreadsheet size={16} />
              {importButtonLabel}
            </button>
          )}
        </div>
        <div className="grid gap-2 sm:grid-cols-[minmax(180px,260px)_150px]">
          <label className="sr-only" htmlFor={`${idPrefix}-search`}>
            Search {pluralLabel} on this page
          </label>
          <input
            id={`${idPrefix}-search`}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Search this page..."
            className={FIELD_CLASS_NAME}
          />
          <label className="sr-only" htmlFor={`${idPrefix}-status`}>
            Filter by status
          </label>
          <select
            id={`${idPrefix}-status`}
            value={status}
            onChange={(event) => onStatusChange(event.target.value)}
            className={FIELD_CLASS_NAME}
          >
            <option value="">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>
      </div>
    </div>
  );
}
