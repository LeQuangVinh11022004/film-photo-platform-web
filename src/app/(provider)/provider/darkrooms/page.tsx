"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Ban, Calendar, Eye, Pencil, Trash2 } from "lucide-react";
import {
  deleteMyProviderSpace,
  getMyProviderSpace,
  listMyProviderSpaces,
  updateMyProviderSpace,
} from "@/features/provider-space/api";
import type {
  DeactivateSpaceCondition,
  ProviderSpace,
} from "@/features/provider-space";
import {
  exportSpacesCsv,
  formatSpaceHourlyRate,
  getProviderSpaceErrorMessage,
  getSpaceConditionTone,
  getSpaceCoverImage,
  getSpaceStatusTone,
} from "@/features/provider-space/utils";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { PageHeader } from "@/shared/components/PageHeader";
import { Pagination } from "@/shared/components/Pagination";
import { ResolvedImage } from "@/shared/components/ResolvedImage";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import type { PagedResponse } from "@/types";

const DarkroomModal = dynamic(
  () =>
    import("@/features/provider-space/components/DarkroomModal").then(
      (m) => m.DarkroomModal,
    ),
  { ssr: false },
);
const ProviderSpaceDetailsDialog = dynamic(
  () =>
    import("@/features/provider-space/components/ProviderSpaceDetailsDialog").then(
      (m) => m.ProviderSpaceDetailsDialog,
    ),
  { ssr: false },
);
const ProviderSpaceAvailabilityModal = dynamic(
  () =>
    import("@/features/provider-space/components/ProviderSpaceAvailabilityModal").then(
      (m) => m.ProviderSpaceAvailabilityModal,
    ),
  { ssr: false },
);
const ProviderSpaceDeactivateModal = dynamic(
  () =>
    import("@/features/provider-space/components/ProviderSpaceDeactivateModal").then(
      (m) => m.ProviderSpaceDeactivateModal,
    ),
  { ssr: false },
);

const pageSize = 5;
const SPACE_TYPE = "DARKROOM" as const;
const fieldClassName =
  "h-10 rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

export default function ProviderDarkroomsPage() {
  const revalidationVersion = useApiRevalidationVersion();
  const { locale, messages } = useProviderLanguage();
  const tableRef = useRef<HTMLElement | null>(null);
  const [result, setResult] = useState<PagedResponse<ProviderSpace> | null>(null);
  const [activeCount, setActiveCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedSpace, setSelectedSpace] = useState<ProviderSpace | null>(null);
  const [managingAvailabilitySpace, setManagingAvailabilitySpace] =
    useState<ProviderSpace | null>(null);
  const [spaceModalOpen, setSpaceModalOpen] = useState(false);
  const [modalVersion, setModalVersion] = useState(0);
  const [spaceModalMode, setSpaceModalMode] = useState<"create" | "edit">("create");
  const [editingSpace, setEditingSpace] = useState<ProviderSpace | null>(null);
  const [pendingDeleteSpace, setPendingDeleteSpace] = useState<ProviderSpace | null>(null);
  const [deletingSpace, setDeletingSpace] = useState(false);
  const [deactivatingSpace, setDeactivatingSpace] = useState<ProviderSpace | null>(null);
  const [deactivating, setDeactivating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      listMyProviderSpaces({
        type: SPACE_TYPE,
        status: status || undefined,
        page: currentPage,
        pageSize,
      }),
      listMyProviderSpaces({
        type: SPACE_TYPE,
        status: "ACTIVE",
        page: 1,
        pageSize: 1,
      }),
    ])
      .then(([spacesResult, activeResult]) => {
        if (cancelled) return;
        if (spacesResult.status === "fulfilled") {
          setResult(spacesResult.value);
          setError("");
        } else {
          setError(getProviderSpaceErrorMessage(spacesResult.reason));
        }
        if (activeResult.status === "fulfilled") {
          setActiveCount(activeResult.value.totalItems);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentPage, reloadKey, status, revalidationVersion]);

  const spaces = useMemo(() => result?.items ?? [], [result?.items]);
  const trimmedQuery = query.trim().toLowerCase();
  const hasActiveFilter = Boolean(status || trimmedQuery);
  const filteredSpaces = useMemo(() => {
    if (!trimmedQuery) return spaces;
    return spaces.filter((space) =>
      `${space.name} ${space.address} ${space.type} ${space.spaceId}`
        .toLowerCase()
        .includes(trimmedQuery),
    );
  }, [spaces, trimmedQuery]);
  const totalCapacity = useMemo(
    () => spaces.reduce((total, space) => total + (space.capacity ?? 0), 0),
    [spaces],
  );

  function resetFilters() {
    if (status) {
      setLoading(true);
      setStatus("");
      setCurrentPage(1);
    }
    setQuery("");
  }

  async function refreshSpaces() {
    const [spacesResult, activeResult] = await Promise.all([
      listMyProviderSpaces({
        type: SPACE_TYPE,
        status: status || undefined,
        page: currentPage,
        pageSize,
      }),
      listMyProviderSpaces({
        type: SPACE_TYPE,
        status: "ACTIVE",
        page: 1,
        pageSize: 1,
      }),
    ]);
    setResult(spacesResult);
    setActiveCount(activeResult.totalItems);
  }

  function startCreate() {
    setError("");
    setEditingSpace(null);
    setSpaceModalMode("create");
    setModalVersion((version) => version + 1);
    setSpaceModalOpen(true);
  }

  function startEdit(space: ProviderSpace) {
    setError("");
    setEditingSpace(space);
    setSpaceModalMode("edit");
    setModalVersion((version) => version + 1);
    setSpaceModalOpen(true);
  }

  async function openDetails(spaceId: string) {
    setDetailLoading(true);
    setError("");
    try {
      setSelectedSpace(await getMyProviderSpace(spaceId));
    } catch (requestError) {
      setError(getProviderSpaceErrorMessage(requestError));
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleDeactivateSpace(data: {
    conditionStatus: DeactivateSpaceCondition;
    statusNote: string | null;
  }) {
    if (!deactivatingSpace) return;
    setDeactivating(true);
    setError("");
    try {
      const updated = await updateMyProviderSpace(deactivatingSpace.spaceId, {
        name: deactivatingSpace.name,
        type: deactivatingSpace.type,
        description: deactivatingSpace.description,
        address: deactivatingSpace.address,
        capacity: deactivatingSpace.capacity,
        hourlyRate: deactivatingSpace.hourlyRate,
        status: "INACTIVE",
        conditionStatus: data.conditionStatus,
        statusNote: data.statusNote,
        details: deactivatingSpace.details,
      });
      if (selectedSpace?.spaceId === updated.spaceId) {
        setSelectedSpace(updated);
      }
      setDeactivatingSpace(null);
      await refreshSpaces();
    } catch (requestError) {
      setError(getProviderSpaceErrorMessage(requestError));
    } finally {
      setDeactivating(false);
    }
  }

  async function handleDeleteSpace() {
    if (!pendingDeleteSpace) return;
    setError("");
    setDeletingSpace(true);
    try {
      await deleteMyProviderSpace(pendingDeleteSpace.spaceId);
      setPendingDeleteSpace(null);
      setSelectedSpace(null);
      if (spaces.length === 1 && currentPage > 1) {
        setCurrentPage((page) => page - 1);
      } else {
        await refreshSpaces();
      }
    } catch (requestError) {
      setError(getProviderSpaceErrorMessage(requestError));
    } finally {
      setDeletingSpace(false);
    }
  }

  async function refreshSelectedSpace(spaceId: string) {
    setSelectedSpace(await getMyProviderSpace(spaceId));
  }

  function handlePageChange(page: number) {
    setLoading(true);
    setCurrentPage(page);
    requestAnimationFrame(() =>
      tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  }

  return (
    <div className="mx-auto max-w-375">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <PageHeader
            eyebrow={messages.common.providerWorkspace}
            title={messages.nav.darkrooms}
            description={
              locale === "vi"
                ? "Quản lý danh sách phòng tối tráng phim, thiết lập tiện ích và trạng thái sẵn sàng."
                : "Manage your film darkrooms, lab amenities, and availability."
            }
          />
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:pt-2">
          <button
            type="button"
            onClick={() => exportSpacesCsv(filteredSpaces, "darkrooms.csv")}
            disabled={!filteredSpaces.length}
            className="h-9 rounded-md bg-[#20221f] px-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#393b36] disabled:opacity-50"
          >
            {messages.common.exportCsv}
          </button>
        </div>
      </div>

      <section aria-label="Darkroom summary" className="mt-3 grid gap-3 sm:grid-cols-3">
        {[
          {
            label: "Total darkrooms",
            value: String(result?.totalItems ?? 0),
            helper: status
              ? `Matching ${status.toLowerCase()} filter`
              : "All darkrooms in your catalogue",
          },
          {
            label: "Active darkrooms",
            value: String(activeCount),
            helper: "Currently available for booking",
          },
          {
            label: "Capacity on this page",
            value: String(totalCapacity),
            helper: "Maximum people across listed darkrooms",
          },
        ].map((metric) => (
          <article
            key={metric.label}
            className="rounded-lg border border-[#e0e0da] bg-white p-4"
          >
            <p className="text-sm text-[#686a64]">{metric.label}</p>
            <p className="mt-2 text-2xl font-semibold text-[#20221f]">{metric.value}</p>
            <p className="mt-1 text-xs text-[#858680]">{metric.helper}</p>
          </article>
        ))}
      </section>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-4 py-3 text-sm text-[#9c4339]"
        >
          {error}
        </p>
      )}
      {detailLoading && (
        <p role="status" className="mt-4 text-sm text-[#777973]">
          Loading darkroom details…
        </p>
      )}
      {loading && !result ? (
        <section className="mt-4 rounded-lg border border-[#e0e0da] bg-white px-5 py-16 text-center text-sm text-[#777973]">
          Loading darkrooms…
        </section>
      ) : !result ? (
        <section className="mt-4 rounded-lg border border-[#e0e0da] bg-white px-5 py-12 text-center">
          <h2 className="text-base font-semibold text-[#20221f]">Could not load darkrooms</h2>
          <p className="mt-2 text-sm text-[#777973]">
            Check your connection and provider access, then try again.
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setError("");
              setReloadKey((key) => key + 1);
            }}
            className="mt-4 h-9 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white hover:bg-[#2f603e]"
          >
            Try again
          </button>
        </section>
      ) : spaces.length === 0 && !hasActiveFilter ? (
        <section className="mt-4 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
          <div className="flex min-h-80 flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#e9eee7] text-lg font-semibold text-[#45644a]">
              DR
            </div>
            <h2 className="mt-5 text-lg font-semibold text-[#20221f]">No darkrooms yet</h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-[#777973]">
              Add your first darkroom to make it available for customers to reserve.
            </p>
            <button
              type="button"
              onClick={startCreate}
              className="mt-5 h-9 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#2f603e]"
            >
              {locale === "vi" ? "Thêm phòng tối mới" : "Add new darkroom"}
            </button>
          </div>
        </section>
      ) : (
        <section
          ref={tableRef}
          className="mt-4 overflow-hidden rounded-lg border border-[#e0e0da] bg-white"
        >
          <div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:px-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#20221f]">
                  {locale === "vi" ? "Tất cả phòng tối" : "All darkrooms"}
                </h2>
                <p className="mt-1 text-sm text-[#777973]">
                  {result?.totalItems ?? 0} darkrooms in your catalogue
                </p>
              </div>
              <Pagination
                currentPage={currentPage}
                totalItems={result?.totalItems ?? 0}
                itemsPerPage={pageSize}
                onPageChange={handlePageChange}
              />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={startCreate}
                  className="h-9 w-fit shrink-0 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#2f603e]"
                >
                  {locale === "vi" ? "Thêm phòng tối mới" : "Add new darkroom"}
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-[minmax(180px,260px)_150px]">
                <label className="sr-only" htmlFor="darkroom-search">
                  Search darkrooms on this page
                </label>
                <input
                  id="darkroom-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search this page..."
                  className={fieldClassName}
                />
                <label className="sr-only" htmlFor="darkroom-status">
                  Filter by status
                </label>
                <select
                  id="darkroom-status"
                  value={status}
                  onChange={(event) => {
                    setLoading(true);
                    setStatus(event.target.value);
                    setCurrentPage(1);
                  }}
                  className={fieldClassName}
                >
                  <option value="">All statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-220 border-collapse text-left">
              <thead className="bg-[#f8f8f5] text-xs font-semibold uppercase text-[#777973]">
                <tr>
                  <th className="px-5 py-3">Darkroom</th>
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
                {filteredSpaces.map((space) => {
                  const coverImage = getSpaceCoverImage(space.images);
                  return (
                    <tr key={space.spaceId} className="transition-colors hover:bg-[#fcfcfa]">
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
                              DR
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#292b27]">{space.name}</p>
                            <p
                              className="mt-0.5 max-w-44 truncate font-mono text-xs text-[#777973]"
                              title={space.spaceId}
                            >
                              #{space.spaceId.slice(0, 8)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-[#686a64]">{space.type}</td>
                      <td className="px-4 py-3.5 text-sm text-[#686a64]">{space.address}</td>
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
                            onClick={() => void openDetails(space.spaceId)}
                            title="View details"
                            aria-label={`View details for ${space.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-[#39724b] hover:bg-[#e5f0e8]"
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setManagingAvailabilitySpace(space)}
                            title="Manage availability"
                            aria-label={`Manage availability for ${space.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-[#39724b] hover:bg-[#e5f0e8]"
                          >
                            <Calendar size={15} />
                          </button>
                          {space.status.toUpperCase() === "ACTIVE" && (
                            <button
                              type="button"
                              onClick={() => {
                                setError("");
                                setDeactivatingSpace(space);
                              }}
                              title="Set inactive"
                              aria-label={`Set ${space.name} inactive`}
                              className="flex h-8 w-8 items-center justify-center rounded-md text-[#93651e] hover:bg-[#f8edd9]"
                            >
                              <Ban size={15} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => startEdit(space)}
                            title="Edit darkroom"
                            aria-label={`Edit ${space.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-[#555750] hover:bg-[#f0f0ec]"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteSpace(space)}
                            title="Delete darkroom"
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
                {filteredSpaces.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-5 py-12 text-center text-sm text-[#777973]"
                    >
                      <p>No darkrooms match your filter or search on this page.</p>
                      {hasActiveFilter && (
                        <button
                          type="button"
                          onClick={resetFilters}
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

          <div className="border-t border-[#e8e8e2] px-5 py-4">
            <Pagination
              currentPage={currentPage}
              totalItems={result?.totalItems ?? 0}
              itemsPerPage={pageSize}
              onPageChange={handlePageChange}
            />
          </div>
        </section>
      )}

      {selectedSpace && (
        <ProviderSpaceDetailsDialog
          space={selectedSpace}
          onClose={() => setSelectedSpace(null)}
          onDelete={(space) => setPendingDeleteSpace(space)}
          onEdit={(space) => {
            setSelectedSpace(null);
            startEdit(space);
          }}
          onManageAvailability={(space) => {
            setSelectedSpace(null);
            setManagingAvailabilitySpace(space);
          }}
          onRefresh={refreshSelectedSpace}
          onUpdated={refreshSpaces}
        />
      )}
      {managingAvailabilitySpace && (
        <ProviderSpaceAvailabilityModal
          key={`space-availability-${managingAvailabilitySpace.spaceId}`}
          space={managingAvailabilitySpace}
          isOpen={Boolean(managingAvailabilitySpace)}
          onClose={() => setManagingAvailabilitySpace(null)}
        />
      )}
      {spaceModalOpen && (
        <DarkroomModal
          key={`darkroom-modal-${modalVersion}`}
          open
          mode={spaceModalMode}
          space={editingSpace}
          error={error || undefined}
          onClose={() => {
            setSpaceModalOpen(false);
            setEditingSpace(null);
          }}
        />
      )}
      {deactivatingSpace && (
        <ProviderSpaceDeactivateModal
          key={`space-deactivate-${deactivatingSpace.spaceId}`}
          space={deactivatingSpace}
          submitting={deactivating}
          error={error || undefined}
          onClose={() => {
            if (!deactivating) {
              setDeactivatingSpace(null);
              setError("");
            }
          }}
          onConfirm={(data) => void handleDeactivateSpace(data)}
        />
      )}
      {pendingDeleteSpace && (
        <ConfirmDeleteDialog
          title="Delete this darkroom?"
          description={`“${pendingDeleteSpace.name}” will be permanently deleted. This action cannot be undone.`}
          confirming={deletingSpace}
          error={error || undefined}
          onCancel={() => {
            if (!deletingSpace) {
              setPendingDeleteSpace(null);
              setError("");
            }
          }}
          onConfirm={() => void handleDeleteSpace()}
        />
      )}
    </div>
  );
}
