"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  createMyProviderSpace,
  deleteMyProviderSpaceWithImages,
  getMyProviderSpace,
  listMyProviderSpaces,
  updateMyProviderSpace,
} from "@/features/provider-space/api";
import { uploadProviderSpaceImage } from "@/features/provider-space/api/uploadImage";
import type {
  DeactivateSpaceCondition,
  ProviderSpace,
  ProviderSpaceRequest,
} from "@/features/provider-space";
import {
  exportSpacesCsv,
  getProviderSpaceErrorMessage,
} from "@/features/provider-space/utils";
import { ProviderSpaceSummaryCards } from "@/features/provider-space/components/ProviderSpaceSummaryCards";
import { ProviderSpaceEmptyState } from "@/features/provider-space/components/ProviderSpaceEmptyState";
import { ProviderSpaceFiltersBar } from "@/features/provider-space/components/ProviderSpaceFiltersBar";
import { ProviderSpaceTable } from "@/features/provider-space/components/ProviderSpaceTable";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { ExcelImportModal } from "@/shared/components/ExcelImportModal";
import { PageHeader } from "@/shared/components/PageHeader";
import { Pagination } from "@/shared/components/Pagination";
import {
  DARKROOM_EXCEL_COLUMNS,
  enrichSpaceWithBestEffortGeocoding,
  parseDarkroomExcelRow,
} from "@/features/provider-space/excelImport";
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

const PAGE_SIZE = 5;
const SPACE_TYPE = "DARKROOM" as const;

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
  const [savingSpace, setSavingSpace] = useState(false);
  const [pendingDeleteSpace, setPendingDeleteSpace] = useState<ProviderSpace | null>(null);
  const [deletingSpace, setDeletingSpace] = useState(false);
  const [deactivatingSpace, setDeactivatingSpace] = useState<ProviderSpace | null>(null);
  const [deactivating, setDeactivating] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      listMyProviderSpaces({
        type: SPACE_TYPE,
        status: status || undefined,
        page: currentPage,
        pageSize: PAGE_SIZE,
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

  const addButtonLabel =
    locale === "vi" ? "Thêm phòng tối mới" : "Add new darkroom";
  const importButtonLabel = locale === "vi" ? "Nhập Excel" : "Import Excel";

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
        pageSize: PAGE_SIZE,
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

  async function handleSaveSpace(
    payload: ProviderSpaceRequest,
    imageFiles?: File[],
  ) {
    setSavingSpace(true);
    setError("");
    try {
      const saved =
        spaceModalMode === "edit" && editingSpace
          ? await updateMyProviderSpace(editingSpace.spaceId, payload)
          : await createMyProviderSpace(payload);

      if (imageFiles && imageFiles.length > 0) {
        const uploadResults = await Promise.allSettled(
          imageFiles.map((file) => uploadProviderSpaceImage(saved.spaceId, file)),
        );
        const failed = uploadResults.filter((r) => r.status === "rejected");
        if (failed.length > 0) {
          setError(
            `Darkroom saved, but ${failed.length}/${imageFiles.length} image(s) failed to upload.`,
          );
        }
      }

      setSpaceModalOpen(false);
      setEditingSpace(null);
      if (selectedSpace?.spaceId === saved.spaceId) {
        setSelectedSpace(await getMyProviderSpace(saved.spaceId));
      }
      await refreshSpaces();
    } catch (requestError) {
      setError(getProviderSpaceErrorMessage(requestError));
    } finally {
      setSavingSpace(false);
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
        city: deactivatingSpace.city ?? null,
        district: deactivatingSpace.district ?? null,
        latitude: deactivatingSpace.latitude ?? null,
        longitude: deactivatingSpace.longitude ?? null,
        floorNumber: deactivatingSpace.floorNumber ?? null,
        hasElevator: deactivatingSpace.hasElevator ?? null,
        capacity: deactivatingSpace.capacity,
        hourlyRate: deactivatingSpace.hourlyRate,
        minBookingHours: deactivatingSpace.minBookingHours ?? null,
        securityDeposit: deactivatingSpace.securityDeposit ?? null,
        cleaningFee: deactivatingSpace.cleaningFee ?? null,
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
    const targetSpaceId = pendingDeleteSpace.spaceId;
    setError("");
    setDeletingSpace(true);
    try {
      await deleteMyProviderSpaceWithImages(targetSpaceId);
      setPendingDeleteSpace(null);
      setSelectedSpace(null);
      if (spaces.length === 1 && currentPage > 1) {
        setCurrentPage((page) => page - 1);
      } else {
        await refreshSpaces();
      }
    } catch (requestError) {
      setError(getProviderSpaceErrorMessage(requestError));
      await refreshSpaces().catch(() => undefined);
      if (selectedSpace?.spaceId === targetSpaceId) {
        await refreshSelectedSpace(targetSpaceId).catch(() => undefined);
      }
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

      <ProviderSpaceSummaryCards
        ariaLabel="Darkroom summary"
        pluralLabel="darkrooms"
        totalItems={result?.totalItems ?? 0}
        activeCount={activeCount}
        totalCapacity={totalCapacity}
        statusFilter={status}
      />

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
        <ProviderSpaceEmptyState
          variant="loading"
          initials="DR"
          singularLabel="darkroom"
          pluralLabel="darkrooms"
          addButtonLabel={addButtonLabel}
        />
      ) : !result ? (
        <ProviderSpaceEmptyState
          variant="error"
          initials="DR"
          singularLabel="darkroom"
          pluralLabel="darkrooms"
          addButtonLabel={addButtonLabel}
          onRetry={() => {
            setLoading(true);
            setError("");
            setReloadKey((key) => key + 1);
          }}
        />
      ) : spaces.length === 0 && !hasActiveFilter ? (
        <ProviderSpaceEmptyState
          variant="empty"
          initials="DR"
          singularLabel="darkroom"
          pluralLabel="darkrooms"
          addButtonLabel={addButtonLabel}
          importButtonLabel={importButtonLabel}
          onAdd={startCreate}
          onImport={() => setImportModalOpen(true)}
        />
      ) : (
        <section
          ref={tableRef}
          className="mt-4 overflow-hidden rounded-lg border border-[#e0e0da] bg-white"
        >
          <ProviderSpaceFiltersBar
            idPrefix="darkroom"
            heading={locale === "vi" ? "Tất cả phòng tối" : "All darkrooms"}
            pluralLabel="darkrooms"
            addButtonLabel={addButtonLabel}
            importButtonLabel={importButtonLabel}
            totalItems={result?.totalItems ?? 0}
            currentPage={currentPage}
            pageSize={PAGE_SIZE}
            query={query}
            status={status}
            onPageChange={handlePageChange}
            onAddClick={startCreate}
            onImportClick={() => setImportModalOpen(true)}
            onQueryChange={setQuery}
            onStatusChange={(value) => {
              setLoading(true);
              setStatus(value);
              setCurrentPage(1);
            }}
          />

          <ProviderSpaceTable
            columnLabel="Darkroom"
            singularLabel="darkroom"
            pluralLabel="darkrooms"
            initials="DR"
            spaces={filteredSpaces}
            hasActiveFilter={hasActiveFilter}
            onResetFilters={resetFilters}
            onView={(spaceId) => void openDetails(spaceId)}
            onManageAvailability={setManagingAvailabilitySpace}
            onDeactivate={(space) => {
              setError("");
              setDeactivatingSpace(space);
            }}
            onEdit={startEdit}
            onDelete={setPendingDeleteSpace}
          />

          <div className="border-t border-[#e8e8e2] px-5 py-4">
            <Pagination
              currentPage={currentPage}
              totalItems={result?.totalItems ?? 0}
              itemsPerPage={PAGE_SIZE}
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
          submitting={savingSpace}
          onSubmit={(data, files) => void handleSaveSpace(data, files)}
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
      <ExcelImportModal
        open={importModalOpen}
        locale={locale}
        title={
          locale === "vi"
            ? "Nhập danh sách Phòng tối từ Excel"
            : "Import Darkrooms from Excel"
        }
        description={
          locale === "vi"
            ? "Tải file mẫu .xlsx, điền thông tin cơ bản (tên, địa chỉ, sức chứa, giá/giờ) và quy trình tráng rửa để tạo nhanh nhiều phòng tối."
            : "Download the .xlsx template and fill in darkroom rows (processes, formats, and lab amenities include smart defaults)."
        }
        templateFilename="provider-darkrooms-template.xlsx"
        columns={DARKROOM_EXCEL_COLUMNS}
        parseRow={(raw) => parseDarkroomExcelRow(raw)}
        importRow={async (item) => {
          const enriched = await enrichSpaceWithBestEffortGeocoding(item);
          await createMyProviderSpace(enriched);
        }}
        onClose={() => setImportModalOpen(false)}
        onCompleted={() => {
          void refreshSpaces();
        }}
      />
    </div>
  );
}
