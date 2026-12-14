"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { PageHeader } from "@/shared/components/PageHeader";
import { Pagination } from "@/shared/components/Pagination";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import type { PagedResponse } from "@/types";
import {
  addMyProviderEquipmentImage,
  createMyProviderEquipment,
  deleteMyProviderEquipment,
  deleteMyProviderEquipmentImage,
  deleteMyProviderEquipmentImageById,
  getMyProviderEquipment,
  listMyProviderEquipment,
  updateMyProviderEquipment,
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
import { EquipmentTable } from "@/features/provider-equipment/components/EquipmentTable";
import {
  getResourceErrorMessage,
  PAGE_SIZE,
} from "@/features/provider-equipment/utils";
import { listMyProviderSpaces } from "@/features/provider-space/api";
import type { ProviderSpace } from "@/features/provider-space";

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
    import("@/features/provider-equipment/components/EquipmentAvailabilityModal").then(
      (m) => m.EquipmentAvailabilityModal,
    ),
  { ssr: false },
);
const EquipmentDeactivateModal = dynamic(
  () =>
    import("@/features/provider-equipment/components/EquipmentDeactivateModal").then(
      (m) => m.EquipmentDeactivateModal,
    ),
  { ssr: false },
);

export default function ProviderEquipmentPage() {
  const revalidationVersion = useApiRevalidationVersion();
  const { locale, messages } = useProviderLanguage();

  const [spaces, setSpaces] = useState<ProviderSpace[]>([]);
  const [pickerError, setPickerError] = useState("");

  const [equipmentResult, setEquipmentResult] =
    useState<PagedResponse<ProviderEquipment> | null>(null);
  const [equipmentLoading, setEquipmentLoading] = useState(true);
  const [equipmentError, setEquipmentError] = useState("");
  const [equipmentPage, setEquipmentPage] = useState(1);
  const [equipmentSpaceId, setEquipmentSpaceId] = useState("");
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

  useEffect(() => {
    let cancelled = false;
    listMyProviderSpaces({ page: 1, pageSize: 100 })
      .then((spaceResult) => {
        if (!cancelled) {
          setSpaces(spaceResult.items);
          setPickerError("");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPickerError(
            "Some resources could not be loaded for the picker. Refresh the page to retry.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [equipmentReloadKey, revalidationVersion]);

  useEffect(() => {
    let cancelled = false;
    listMyProviderEquipment({
      spaceId: equipmentSpaceId || undefined,
      status: equipmentStatus || undefined,
      category: equipmentCategory || undefined,
      page: equipmentPage,
      pageSize: PAGE_SIZE,
    })
      .then((data) => {
        if (!cancelled) {
          setEquipmentResult(data);
          setEquipmentError("");
        }
      })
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
    equipmentPage,
    equipmentSpaceId,
    equipmentStatus,
    equipmentCategory,
    equipmentReloadKey,
    revalidationVersion,
  ]);

  const deferredEquipmentQuery = useDeferredValue(equipmentQuery);

  const spaceNameById = useMemo(
    () => new Map(spaces.map((s) => [s.spaceId, s.name])),
    [spaces],
  );

  const equipmentItems = useMemo(() => {
    const q = deferredEquipmentQuery.trim().toLowerCase();
    const list = equipmentResult?.items ?? [];
    if (!q) return list;
    return list.filter((item) =>
      `${item.name} ${item.serialNumber ?? ""} ${item.category} ${item.equipmentType} ${item.variant ?? ""} ${item.equipmentId}`
        .toLowerCase()
        .includes(q),
    );
  }, [equipmentResult, deferredEquipmentQuery]);

  const activeOnPage = useMemo(
    () =>
      equipmentItems.filter((item) => item.status.toUpperCase() === "ACTIVE")
        .length,
    [equipmentItems],
  );

  const goodConditionOnPage = useMemo(
    () =>
      equipmentItems.filter(
        (item) => item.conditionStatus.toUpperCase() === "GOOD",
      ).length,
    [equipmentItems],
  );

  async function openEquipmentDetail(equipmentId: string) {
    setEquipmentError("");
    try {
      setSelectedEquipment(await getMyProviderEquipment(equipmentId));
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
    setSavingEquipment(true);
    setEquipmentError("");
    try {
      const files = imageOptions?.newImageFiles ?? [];
      for (const input of items) {
        const created = await createMyProviderEquipment(input);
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
      let updated = await updateMyProviderEquipment(
        editingEquipment.equipmentId,
        input,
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
      const updated = await updateMyProviderEquipment(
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
      await deleteMyProviderEquipment(pendingDeleteEquipment.equipmentId);
      if (
        selectedEquipment?.equipmentId === pendingDeleteEquipment.equipmentId
      ) {
        setSelectedEquipment(null);
      }
      setPendingDeleteEquipment(null);
      if ((equipmentResult?.items.length ?? 0) <= 1 && equipmentPage > 1) {
        setEquipmentPage((p) => p - 1);
      } else {
        setEquipmentReloadKey((k) => k + 1);
      }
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
          {pickerError && (
            <p
              role="alert"
              className="mb-4 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-4 py-3 text-sm text-[#9c4339]"
            >
              {pickerError}
            </p>
          )}
        </div>
      </div>

      <EquipmentSummaryCards
        totalItems={equipmentResult?.totalItems ?? 0}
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
          totalItems={equipmentResult?.totalItems ?? 0}
          query={equipmentQuery}
          spaceId={equipmentSpaceId}
          category={equipmentCategory}
          status={equipmentStatus}
          spaces={spaces}
          onQueryChange={setEquipmentQuery}
          onSpaceChange={(value) => {
            setEquipmentLoading(true);
            setEquipmentSpaceId(value);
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
        />

        <EquipmentTable
          items={equipmentItems}
          loading={equipmentLoading}
          spaceNameById={spaceNameById}
          onView={(id) => void openEquipmentDetail(id)}
          onManageAvailability={setManagingAvailabilityEquipment}
          onDeactivate={(item) => {
            setEquipmentError("");
            setDeactivatingEquipment(item);
          }}
          onEdit={startEditEquipment}
          onDelete={setPendingDeleteEquipment}
        />

        <div className="border-t border-[#e8e8e2] px-5 py-4">
          <Pagination
            currentPage={equipmentPage}
            totalItems={equipmentResult?.totalItems ?? 0}
            itemsPerPage={PAGE_SIZE}
            onPageChange={(nextPage) => {
              setEquipmentLoading(true);
              setEquipmentPage(nextPage);
            }}
          />
        </div>
      </section>

      {selectedEquipment && (
        <EquipmentDetailsModal
          equipment={selectedEquipment}
          spaceName={spaceNameById.get(selectedEquipment.spaceId)}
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
          spaceName={spaceNameById.get(managingAvailabilityEquipment.spaceId)}
          isOpen={Boolean(managingAvailabilityEquipment)}
          onClose={() => setManagingAvailabilityEquipment(null)}
        />
      )}

      {equipmentModalOpen && (
        <EquipmentModal
          key={`equipment-modal-${equipmentModalVersion}`}
          open={equipmentModalOpen}
          mode={equipmentModalMode}
          spaces={spaces}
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
    </div>
  );
}
