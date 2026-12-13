"use client";

import { Ban, Calendar, Eye, Pencil, Trash2 } from "lucide-react";
import type { ProviderSpace } from "@/features/provider-space";
import {
  formatSpaceHourlyRate,
  getSpaceConditionTone,
  getSpaceCoverImage,
  getSpaceStatusTone,
} from "@/features/provider-space/utils";
import { ResolvedImage } from "@/shared/components/ResolvedImage";

export interface ProviderSpaceTableProps {
  columnLabel: string;
  singularLabel: string;
  pluralLabel: string;
  initials: string;
  spaces: ProviderSpace[];
  hasActiveFilter: boolean;
  onResetFilters: () => void;
  onView: (spaceId: string) => void;
  onManageAvailability: (space: ProviderSpace) => void;
  onDeactivate: (space: ProviderSpace) => void;
  onEdit: (space: ProviderSpace) => void;
  onDelete: (space: ProviderSpace) => void;
}

export function ProviderSpaceTable({
  columnLabel,
  singularLabel,
  pluralLabel,
  initials,
  spaces,
  hasActiveFilter,
  onResetFilters,
  onView,
  onManageAvailability,
  onDeactivate,
  onEdit,
  onDelete,
}: ProviderSpaceTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-220 border-collapse text-left">
        <thead className="bg-[#f8f8f5] text-xs font-semibold uppercase text-[#777973]">
          <tr>
            <th className="px-5 py-3">{columnLabel}</th>
            <th className="px-4 py-3">Type</th>
            <th className="px-4 py-3">Address</th>
            <th className="px-4 py-3">Capacity</th>
            <th className="px-4 py-3">Hourly rate</th>
            <th className="px-4 py-3">Condition</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-5 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#eeeeea]">
          {spaces.map((space) => {
            const coverImage = getSpaceCoverImage(space.images);
            return (
              <tr
                key={space.spaceId}
                className="transition-colors hover:bg-[#fcfcfa]"
              >
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    {coverImage?.imageUrl ? (
                      <ResolvedImage
                        src={coverImage.imageUrl}
                        alt={space.name}
                        loading="lazy"
                        decoding="async"
                        className="h-9 w-9 shrink-0 rounded-sm object-cover"
                      />
                    ) : (
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-[#e9eee7] text-xs font-semibold text-[#45644a]">
                        {initials}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#292b27]">
                        {space.name}
                      </p>
                      <p
                        className="mt-0.5 max-w-44 truncate font-mono text-xs text-[#777973]"
                        title={space.spaceId}
                      >
                        #{space.spaceId.slice(0, 8)}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3.5 text-sm text-[#686a64]">
                  {space.type}
                </td>
                <td className="px-4 py-3.5 text-sm text-[#686a64]">
                  {space.address}
                </td>
                <td className="px-4 py-3.5 text-sm text-[#686a64]">
                  {space.capacity == null ? "—" : `${space.capacity} people`}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-sm text-[#686a64]">
                  {formatSpaceHourlyRate(space.hourlyRate)}
                </td>
                <td className="px-4 py-3.5">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getSpaceConditionTone(space.conditionStatus)}`}
                  >
                    {(space.conditionStatus || "GOOD").toUpperCase()}
                  </span>
                </td>
                <td className="px-4 py-3.5">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getSpaceStatusTone(space.status)}`}
                  >
                    {space.status}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-right">
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => onView(space.spaceId)}
                      title="View details"
                      aria-label={`View details for ${space.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#39724b] hover:bg-[#e5f0e8]"
                    >
                      <Eye size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onManageAvailability(space)}
                      title="Manage availability"
                      aria-label={`Manage availability for ${space.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#39724b] hover:bg-[#e5f0e8]"
                    >
                      <Calendar size={15} />
                    </button>
                    {space.status.toUpperCase() === "ACTIVE" && (
                      <button
                        type="button"
                        onClick={() => onDeactivate(space)}
                        title="Set inactive"
                        aria-label={`Set ${space.name} inactive`}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-[#93651e] hover:bg-[#f8edd9]"
                      >
                        <Ban size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onEdit(space)}
                      title={`Edit ${singularLabel}`}
                      aria-label={`Edit ${space.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#555750] hover:bg-[#f0f0ec]"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(space)}
                      title={`Delete ${singularLabel}`}
                      aria-label={`Delete ${space.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#a34d42] hover:bg-[#fbefed]"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
          {spaces.length === 0 && (
            <tr>
              <td
                colSpan={8}
                className="px-5 py-12 text-center text-sm text-[#777973]"
              >
                <p>
                  No {pluralLabel} match your filter or search on this page.
                </p>
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="mt-3 h-8 rounded-md border border-[#d8d8d1] bg-white px-3 text-xs font-semibold text-[#343630] transition-colors hover:bg-[#f5f5f1]"
                  >
                    Reset filters
                  </button>
                )}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
