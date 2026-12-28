"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { PageHeader } from "@/shared/components/PageHeader";
import { Pagination } from "@/shared/components/Pagination";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { ExcelImportModal } from "@/shared/components/ExcelImportModal";
import {
  EQUIPMENT_EXCEL_COLUMNS,
  parseEquipmentExcelRow,
} from "@/features/provider-equipment/excelImport";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import {
  addMyProviderEquipmentImage,
  addMyProviderEquipmentUnit,
  createMyProviderEquipment,
  deleteAllMyProviderEquipmentImages,
  deleteMyProviderEquipment,
  deleteMyProviderEquipmentImage,
  deleteMyProviderEquipmentImageById,
  getMyProviderEquipment,
  listMyProviderEquipment,
  updateMyProviderEquipment,
  updateMyProviderEquipmentCatalog,
  updateMyProviderEquipmentUnit,
} from "@/features/provider-equipment/api";
import type {
  ProviderEquipment,
  ProviderEquipmentCreateRequest,
  ProviderEquipmentUpdateRequest,
} from "@/features/provider-equipment";
import type { EquipmentModalImageOptions } from "@/features/provider-equipment/components/EquipmentModal";
import type { DeactivateEquipmentCondition } from "@/features/provider-equipment/components/EquipmentDeactivateModal";
import { EquipmentSummaryCards } from "@/features/provider-equipment/components/EquipmentSummaryCards";
import { EquipmentFiltersBar } from "@/features/provider-equipment/components/EquipmentFiltersBar";
import {
  EquipmentTable,
  type GroupedEquipmentRow,
} from "@/features/provider-equipment/components/EquipmentTable";
import {
  getResourceErrorMessage,
  PAGE_SIZE,
} from "@/features/provider-equipment/utils";

const EquipmentModal = dynamic(
  () =>
    import("@/features/provider-equipment/components/EquipmentModal").then(
      (m) => m.EquipmentModal,
    ),
  { ssr: false },
);
const EquipmentDetailsModal = dynamic(
  () =>
    import("@/features/provider-equipment/components/EquipmentDetailsModal").then(
      (m) => m.EquipmentDetailsModal,
    ),
  { ssr: false },
);
const EquipmentAvailabilityModal = dynamic(
  () =>
    import(
      "@/features/provider-equipment/components/EquipmentAvailabilityModal"
    ).then((m) => m.EquipmentAvailabilityModal),
  { ssr: false },
);
const EquipmentDeactivateModal = dynamic(
  () =>
    import(
      "@/features/provider-equipment/components/EquipmentDeactivateModal"
    ).then((m) => m.EquipmentDeactivateModal),
  { ssr: false },
);

export default function ProviderEquipmentPage() {
  const revalidationVersion = useApiRevalidationVersion();
  const { locale, messages } = useProviderLanguage();

  const [allEquipmentItems, setAllEquipmentItems] = useState<
    ProviderEquipment[]
  >([]);
  const [equipmentLoading, setEquipmentLoading] = useState(true);
  const [equipmentError, setEquipmentError] = useState("");
  const [equipmentPage, setEquipmentPage] = useState(1);
  const [equipmentStatus, setEquipmentStatus] = useState("");
  const [equipmentCategory, setEquipmentCategory] = useState("");
  const [equipmentQuery, setEquipmentQuery] = useState("");
  const [equipmentReloadKey, setEquipmentReloadKey] = useState(0);

  const [selectedEquipment, setSelectedEquipment] =
    useState<ProviderEquipment | null>(null);
  const [equipmentModalOpen, setEquipmentModalOpen] = useState(false);
  const [equipmentModalVersion, setEquipmentModalVersion] = useState(0);
  const [equipmentModalMode, setEquipmentModalMode] = useState<
    "create" | "edit"
  >("create");
  const [editingEquipment, setEditingEquipment] =
    useState<ProviderEquipment | null>(null);
  const [savingEquipment, setSavingEquipment] = useState(false);
  const [pendingDeleteEquipment, setPendingDeleteEquipment] =
    useState<ProviderEquipment | null>(null);
  const [deletingEquipment, setDeletingEquipment] = useState(false);
  const [managingAvailabilityEquipment, setManagingAvailabilityEquipment] =
    useState<ProviderEquipment | null>(null);
  const [deactivatingEquipment, setDeactivatingEquipment] =
    useState<ProviderEquipment | null>(null);
  const [deactivating, setDeactivating] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const fetchAllPages = async () => {
      const firstPage = await listMyProviderEquipment({
        status: equipmentStatus || undefined,
        category: equipmentCategory || undefined,
        page: 1,
        pageSize: 100,
      });
      if (cancelled) return;
      let combined = [...firstPage.items];
      const totalPages = firstPage.totalPages ?? 1;
      if (totalPages > 1) {
        const rest = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, i) =>
            listMyProviderEquipment({
              status: equipmentStatus || undefined,
              category: equipmentCategory || undefined,
              page: i + 2,
              pageSize: 100,
            }),
          ),
        );
        if (cancelled) return;
        for (const pageData of rest) {
          combined = combined.concat(pageData.items);
        }
      }
      setAllEquipmentItems(combined);
      setEquipmentError("");
    };

    fetchAllPages()
      .catch((err: unknown) => {
        if (!cancelled) setEquipmentError(getResourceErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setEquipmentLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    equipmentStatus,
    equipmentCategory,
    equipmentReloadKey,
    revalidationVersion,
  ]);

  const deferredEquipmentQuery = useDeferredValue(equipmentQuery);

  const groupedEquipmentRows = useMemo<GroupedEquipmentRow[]>(() => {
    const groups = new Map<string, GroupedEquipmentRow>();
    for (const item of allEquipmentItems) {
      const key = item.name.trim().toLowerCase();
      const itemCount =
        item.units && item.units.length > 0 ? item.units.length : 1;
      const existing = groups.get(key);
      if (existing) {
        existing.quantity += itemCount;
      } else {
        groups.set(key, { item, quantity: itemCount });
      }
    }
    const q = deferredEquipmentQuery.trim().toLowerCase();
    const list = Array.from(groups.values());
    if (!q) return list;
    return list.filter(({ item }) =>
      `${item.name} ${item.serialNumber ?? ""} ${item.category} ${item.equipmentType} ${item.variant ?? ""} ${item.equipmentId}`
        .toLowerCase()
        .includes(q),
    );
  }, [allEquipmentItems, deferredEquipmentQuery]);

  const totalGroupedPages = Math.max(
    1,
    Math.ceil(groupedEquipmentRows.length / PAGE_SIZE),
  );
  const currentSafePage = Math.min(equipmentPage, totalGroupedPages);

  const paginatedGroupedRows = useMemo(() => {
    const start = (currentSafePage - 1) * PAGE_SIZE;
    return groupedEquipmentRows.slice(start, start + PAGE_SIZE);
  }, [groupedEquipmentRows, currentSafePage]);

  const activeOnPage = useMemo(
    () =>
      paginatedGroupedRows.filter(
        ({ item }) => item.status.toUpperCase() === "ACTIVE",
      ).length,
    [paginatedGroupedRows],
  );

  const goodConditionOnPage = useMemo(
    () =>
      paginatedGroupedRows.filter(
        ({ item }) => item.conditionStatus.toUpperCase() === "GOOD",
      ).length,
    [paginatedGroupedRows],
  );

  async function openEquipmentDetail(equipmentId: string) {
    setEquipmentError("");
    try {
      const detail = await getMyProviderEquipment(equipmentId);
      const sameNameItems = allEquipmentItems.filter(
        (item) =>
          item.name.trim().toLowerCase() === detail.name.trim().toLowerCase(),
      );
      const unitMap = new Map(
        (detail.units ?? []).map((u) => [
          u.unitId,
          { ...u, equipmentId: u.equipmentId ?? detail.equipmentId },
        ]),
      );
      for (const sibling of sameNameItems) {
        if (sibling.units && sibling.units.length > 0) {
          for (const u of sibling.units) {
            if (!unitMap.has(u.unitId)) {
              unitMap.set(u.unitId, {
                ...u,
                equipmentId: u.equipmentId ?? sibling.equipmentId,
              });
            }
          }
        } else {
          const fallbackId = sibling.unitId ?? sibling.equipmentId;
          if (!unitMap.has(fallbackId)) {
            unitMap.set(fallbackId, {
              unitId: fallbackId,
              equipmentId: sibling.equipmentId,
              serialNumber: sibling.serialNumber,
              status: sibling.status,
              conditionStatus: sibling.conditionStatus,
              statusNote: sibling.statusNote,
            });
          }
        }
      }
      setSelectedEquipment({
        ...detail,
        units: Array.from(unitMap.values()),
      });
    } catch (err) {
      setEquipmentError(getResourceErrorMessage(err));
    }
  }

  function startCreateEquipment() {
    setEquipmentError("");
    setEditingEquipment(null);
    setEquipmentModalMode("create");
    setEquipmentModalVersion((v) => v + 1);
    setEquipmentModalOpen(true);
  }

  function startEditEquipment(item: ProviderEquipment) {
    setEquipmentError("");
    setEditingEquipment(item);
    setEquipmentModalMode("edit");
    setEquipmentModalVersion((v) => v + 1);
    setEquipmentModalOpen(true);
  }

  async function handleCreateEquipment(
    items: ProviderEquipmentCreateRequest[],
    imageOptions?: EquipmentModalImageOptions,
  ) {
    if (items.length === 0) return;
    setSavingEquipment(true);
    setEquipmentError("");
    try {
      const files = imageOptions?.newImageFiles ?? [];
      const [primary, ...additionalUnits] = items;
      const created = await createMyProviderEquipment(primary);

      for (const extra of additionalUnits) {
        await addMyProviderEquipmentUnit(created.equipmentId, {
          serialNumber: extra.serialNumber,
          status: "ACTIVE",
          conditionStatus: "GOOD",
          statusNote: null,
        });
      }

      if (files.length > 0) {
        try {
          for (const file of files) {
            await addMyProviderEquipmentImage(created.equipmentId, file);
          }
        } catch (uploadErr) {
          setEquipmentModalOpen(false);
          setEquipmentReloadKey((k) => k + 1);
          setEquipmentError(
            `Equipment created, but image upload failed: ${getResourceErrorMessage(uploadErr)}`,
          );
          return;
        }
      }
      setEquipmentModalOpen(false);
      setEquipmentReloadKey((k) => k + 1);
    } catch (err) {
      setEquipmentError(getResourceErrorMessage(err));
    } finally {
      setSavingEquipment(false);
    }
  }

  async function handleUpdateEquipment(
    input: ProviderEquipmentUpdateRequest,
    imageOptions?: EquipmentModalImageOptions,
  ) {
    if (!editingEquipment) return;
    setSavingEquipment(true);
    setEquipmentError("");
    try {
      let updated = await updateMyProviderEquipmentCatalog(
        editingEquipment.equipmentId,
        {
          equipmentType: input.equipmentType,
          name: input.name,
          category: input.category,
          variant: input.variant ?? null,
          description: input.description ?? null,
          specificationsJson: input.specificationsJson ?? null,
          rentalPrice: input.rentalPrice ?? null,
        },
      );
      if (imageOptions?.removedImageIds?.length) {
        for (const imageId of imageOptions.removedImageIds) {
          updated = await deleteMyProviderEquipmentImageById(
            editingEquipment.equipmentId,
            imageId,
          );
        }
      }
      if (imageOptions?.removeLegacyImage && editingEquipment.imageUrl) {
        await deleteMyProviderEquipmentImage(editingEquipment.equipmentId);
        updated = { ...updated, imageUrl: null };
      }
      if (imageOptions?.newImageFiles?.length) {
        for (const file of imageOptions.newImageFiles) {
          updated = await addMyProviderEquipmentImage(
            editingEquipment.equipmentId,
            file,
          );
        }
      }
      setEquipmentModalOpen(false);
      setEditingEquipment(null);
      if (selectedEquipment?.equipmentId === updated.equipmentId) {
        setSelectedEquipment(updated);
      }
      setEquipmentReloadKey((k) => k + 1);
    } catch (err) {
      setEquipmentError(getResourceErrorMessage(err));
    } finally {
      setSavingEquipment(false);
    }
  }

  async function handleDeactivateEquipment(data: {
    conditionStatus: DeactivateEquipmentCondition;
    statusNote: string | null;
  }) {
    if (!deactivatingEquipment) return;
    setDeactivating(true);
    setEquipmentError("");
    try {
      const units = deactivatingEquipment.units ?? [];
      let updated: ProviderEquipment;
      if (units.length > 0) {
        for (const u of units) {
          const targetEqId = u.equipmentId ?? deactivatingEquipment.equipmentId;
          await updateMyProviderEquipmentUnit(targetEqId, u.unitId, {
            serialNumber: u.serialNumber ?? deactivatingEquipment.serialNumber ?? "",
            status: "INACTIVE",
            conditionStatus: data.conditionStatus,
            statusNote: data.statusNote,
          });
        }
        updated = await getMyProviderEquipment(deactivatingEquipment.equipmentId);
      } else {
        updated = await updateMyProviderEquipment(
          deactivatingEquipment.equipmentId,
          {
            equipmentType: deactivatingEquipment.equipmentType,
            name: deactivatingEquipment.name,
            category: deactivatingEquipment.category,
            serialNumber: deactivatingEquipment.serialNumber ?? "",
            variant: deactivatingEquipment.variant ?? null,
            description: deactivatingEquipment.description ?? null,
            specificationsJson: deactivatingEquipment.specificationsJson ?? null,
            rentalPrice: deactivatingEquipment.rentalPrice ?? null,
            status: "INACTIVE",
            conditionStatus: data.conditionStatus,
            statusNote: data.statusNote,
          },
        );
      }
      if (selectedEquipment?.equipmentId === updated.equipmentId) {
        setSelectedEquipment(updated);
      }
      setDeactivatingEquipment(null);
      setEquipmentReloadKey((k) => k + 1);
    } catch (err) {
      setEquipmentError(getResourceErrorMessage(err));
    } finally {
      setDeactivating(false);
    }
  }

  async function confirmDeleteEquipment() {
    if (!pendingDeleteEquipment) return;
    setDeletingEquipment(true);
    setEquipmentError("");
    try {
      const targetName = pendingDeleteEquipment.name.trim().toLowerCase();
      const relatedItems = allEquipmentItems.filter(
        (item) => item.name.trim().toLowerCase() === targetName,
      );
      const targets =
        relatedItems.length > 0 ? relatedItems : [pendingDeleteEquipment];

      // 1. Delete all images of all related equipment records first
      for (const item of targets) {
        await deleteAllMyProviderEquipmentImages(item.equipmentId);
      }

      // 2. Then delete all related equipment records
      for (const item of targets) {
        await deleteMyProviderEquipment(item.equipmentId);
      }

      if (
        selectedEquipment &&
        targets.some((t) => t.equipmentId === selectedEquipment.equipmentId)
      ) {
        setSelectedEquipment(null);
      }
      setPendingDeleteEquipment(null);
      setEquipmentReloadKey((k) => k + 1);
    } catch (err) {
      setEquipmentError(getResourceErrorMessage(err));
    } finally {
      setDeletingEquipment(false);
    }
  }

  return (
    <div className="mx-auto max-w-375">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <PageHeader
            eyebrow={messages.common.providerWorkspace}
            title={messages.nav.equipments}
            description={
              locale === "vi"
                ? "Quản lý thiết bị chụp ảnh và phòng tối, số lượng và lịch sẵn sàng."
                : "Manage studio and darkroom equipment, stock quantities, and availability."
            }
          />
        </div>
      </div>

      <EquipmentSummaryCards
        totalItems={groupedEquipmentRows.length}
        activeOnPage={activeOnPage}
        goodConditionOnPage={goodConditionOnPage}
      />

      {equipmentError && (
        <p
          role="alert"
          className="mt-4 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-4 py-3 text-sm text-[#9c4339]"
        >
          {equipmentError}
        </p>
      )}

      <section className="mt-4 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
        <EquipmentFiltersBar
          totalItems={groupedEquipmentRows.length}
          query={equipmentQuery}
          category={equipmentCategory}
          status={equipmentStatus}
          onQueryChange={(value) => {
            setEquipmentQuery(value);
            setEquipmentPage(1);
          }}
          onCategoryChange={(value) => {
            setEquipmentLoading(true);
            setEquipmentCategory(value);
            setEquipmentPage(1);
          }}
          onStatusChange={(value) => {
            setEquipmentLoading(true);
            setEquipmentStatus(value);
            setEquipmentPage(1);
          }}
          onAddClick={startCreateEquipment}
          onImportClick={() => setImportModalOpen(true)}
          importButtonLabel={locale === "vi" ? "Nhập Excel" : "Import Excel"}
        />

        <EquipmentTable
          rows={paginatedGroupedRows}
          loading={equipmentLoading}
          onView={(id) => void openEquipmentDetail(id)}
          onManageAvailability={setManagingAvailabilityEquipment}
          onEdit={startEditEquipment}
          onDelete={setPendingDeleteEquipment}
        />

        <div className="border-t border-[#e8e8e2] px-5 py-4">
          <Pagination
            currentPage={currentSafePage}
            totalItems={groupedEquipmentRows.length}
            itemsPerPage={PAGE_SIZE}
            onPageChange={(nextPage) => setEquipmentPage(nextPage)}
          />
        </div>
      </section>

      {selectedEquipment && (
        <EquipmentDetailsModal
          equipment={selectedEquipment}
          onClose={() => setSelectedEquipment(null)}
          onEdit={(item) => {
            setSelectedEquipment(null);
            startEditEquipment(item);
          }}
          onManageAvailability={(item) => {
            setSelectedEquipment(null);
            setManagingAvailabilityEquipment(item);
          }}
          onUpdated={(updated) => {
            setSelectedEquipment(updated);
            setEquipmentReloadKey((k) => k + 1);
          }}
        />
      )}

      {managingAvailabilityEquipment && (
        <EquipmentAvailabilityModal
          key={`equipment-availability-${managingAvailabilityEquipment.equipmentId}`}
          equipment={managingAvailabilityEquipment}
          isOpen={Boolean(managingAvailabilityEquipment)}
          onClose={() => setManagingAvailabilityEquipment(null)}
        />
      )}

      {equipmentModalOpen && (
        <EquipmentModal
          key={`equipment-modal-${equipmentModalVersion}`}
          open={equipmentModalOpen}
          mode={equipmentModalMode}
          equipment={editingEquipment}
          error={equipmentError || undefined}
          submitting={savingEquipment}
          onClose={() => {
            setEquipmentModalOpen(false);
            setEditingEquipment(null);
          }}
          onCreate={(data, imageOptions) =>
            void handleCreateEquipment(data, imageOptions)
          }
          onUpdate={(data, imageOptions) =>
            void handleUpdateEquipment(data, imageOptions)
          }
        />
      )}

      {deactivatingEquipment && (
        <EquipmentDeactivateModal
          key={`equipment-deactivate-${deactivatingEquipment.equipmentId}`}
          equipment={deactivatingEquipment}
          submitting={deactivating}
          error={equipmentError || undefined}
          onClose={() => {
            if (!deactivating) {
              setDeactivatingEquipment(null);
              setEquipmentError("");
            }
          }}
          onConfirm={(data) => void handleDeactivateEquipment(data)}
        />
      )}

      {pendingDeleteEquipment && (
        <ConfirmDeleteDialog
          title="Delete this equipment?"
          description={`“${pendingDeleteEquipment.name}” will be permanently deleted. If it has booking or package history, set its status to INACTIVE instead.`}
          confirming={deletingEquipment}
          error={equipmentError || undefined}
          onCancel={() => {
            if (!deletingEquipment) {
              setPendingDeleteEquipment(null);
              setEquipmentError("");
            }
          }}
          onConfirm={() => void confirmDeleteEquipment()}
        />
      )}

      <ExcelImportModal
        open={importModalOpen}
        locale={locale}
        title={
          locale === "vi"
            ? "Nhập danh sách Thiết bị từ Excel"
            : "Import Equipment from Excel"
        }
        description={
          locale === "vi"
            ? "Hỗ trợ nhập nhiều mã serial trên cùng 1 dòng (ngăn cách bằng dấu ; hoặc ,) và thông số dạng Key: Value mà không cần gõ JSON."
            : "Supports multiple serial numbers per row (separated by ; or ,) and plain Key: Value specifications without writing JSON."
        }
        templateFilename="provider-equipment-template.xlsx"
        columns={EQUIPMENT_EXCEL_COLUMNS}
        parseRow={(raw) => parseEquipmentExcelRow(raw)}
        importRow={async (item) => {
          const created = await createMyProviderEquipment(item.primary);
          for (const extraSerial of item.extraSerialNumbers) {
            await addMyProviderEquipmentUnit(created.equipmentId, {
              serialNumber: extraSerial,
              status: "ACTIVE",
              conditionStatus: "GOOD",
              statusNote: null,
            });
          }
        }}
        onClose={() => setImportModalOpen(false)}
        onCompleted={() => {
          setEquipmentReloadKey((k) => k + 1);
        }}
      />
    </div>
  );
}
