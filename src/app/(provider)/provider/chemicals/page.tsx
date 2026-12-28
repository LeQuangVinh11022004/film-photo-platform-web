"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { PageHeader } from "@/shared/components/PageHeader";
import { Pagination } from "@/shared/components/Pagination";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { ExcelImportModal } from "@/shared/components/ExcelImportModal";
import {
  CHEMICAL_EXCEL_COLUMNS,
  parseChemicalExcelRow,
} from "@/features/provider-chemical/excelImport";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import type { PagedResponse } from "@/types";
import {
  adjustMyProviderChemicalStock,
  createMyProviderChemical,
  deleteMyProviderChemicalImage,
  deleteMyProviderChemicalWithImage,
  getMyProviderChemical,
  listMyProviderChemicals,
  updateMyProviderChemical,
  uploadMyProviderChemicalImage,
} from "@/features/provider-chemical/api";
import type {
  ProviderChemical,
  ProviderChemicalRequest,
  ProviderChemicalStockAdjustmentRequest,
} from "@/features/provider-chemical";
import type {
  ChemicalFormValues,
  ChemicalModalImageOptions,
} from "@/features/provider-chemical/components/ChemicalModal";
import type { StockAdjustmentFormValues } from "@/features/provider-chemical/components/ChemicalStockAdjustmentModal";
import { ChemicalSummaryCards } from "@/features/provider-chemical/components/ChemicalSummaryCards";
import { ChemicalFiltersBar } from "@/features/provider-chemical/components/ChemicalFiltersBar";
import { ChemicalTable } from "@/features/provider-chemical/components/ChemicalTable";
import {
  getChemicalErrorMessage,
  PAGE_SIZE,
} from "@/features/provider-chemical/utils";
import { listMyProviderSpaces } from "@/features/provider-space/api";
import type { ProviderSpace } from "@/features/provider-space";

const ChemicalDetailsModal = dynamic(
  () =>
    import("@/features/provider-chemical/components/ChemicalDetailsModal").then(
      (m) => m.ChemicalDetailsModal,
    ),
  { ssr: false },
);
const ChemicalModal = dynamic(
  () =>
    import("@/features/provider-chemical/components/ChemicalModal").then(
      (m) => m.ChemicalModal,
    ),
  { ssr: false },
);
const ChemicalStockAdjustmentModal = dynamic(
  () =>
    import(
      "@/features/provider-chemical/components/ChemicalStockAdjustmentModal"
    ).then((m) => m.ChemicalStockAdjustmentModal),
  { ssr: false },
);

const INITIAL_CHEMICAL_FORM: ChemicalFormValues = {
  name: "",
  chemicalType: "DEVELOPER",
  brand: "",
  stockQuantity: "0",
  stockUnit: "L",
  minimumStock: "0.5",
  unitCost: "",
  unitSellingPrice: "150000",
  expiresOn: "",
  status: "ACTIVE",
  statusNote: "",
};

const INITIAL_STOCK_FORM: StockAdjustmentFormValues = {
  movementType: "PURCHASE",
  quantityDelta: "1",
  unitCost: "",
  expiresOn: "",
  batchNumber: "",
  openedShelfLifeDays: "",
  supplierOrReference: "",
  note: "",
};

export default function ProviderChemicalsPage() {
  const revalidationVersion = useApiRevalidationVersion();
  const { locale, messages } = useProviderLanguage();

  const [spaces, setSpaces] = useState<ProviderSpace[]>([]);
  const [pickerError, setPickerError] = useState("");

  const [chemicalResult, setChemicalResult] =
    useState<PagedResponse<ProviderChemical> | null>(null);
  const [chemicalLoading, setChemicalLoading] = useState(true);
  const [chemicalError, setChemicalError] = useState("");
  const [chemicalModalNotice, setChemicalModalNotice] = useState("");
  const [chemicalPage, setChemicalPage] = useState(1);
  const [chemicalDarkroomId, setChemicalDarkroomId] = useState("");
  const [chemicalStatus, setChemicalStatus] = useState("");
  const [chemicalQuery, setChemicalQuery] = useState("");
  const [chemicalReloadKey, setChemicalReloadKey] = useState(0);

  const [selectedChemical, setSelectedChemical] =
    useState<ProviderChemical | null>(null);
  const [chemicalModalOpen, setChemicalModalOpen] = useState(false);
  const [chemicalModalVersion, setChemicalModalVersion] = useState(0);
  const [editingChemical, setEditingChemical] =
    useState<ProviderChemical | null>(null);
  const [savingChemical, setSavingChemical] = useState(false);
  const [pendingDeleteChemical, setPendingDeleteChemical] =
    useState<ProviderChemical | null>(null);
  const [deletingChemical, setDeletingChemical] = useState(false);

  const [chemicalForm, setChemicalForm] =
    useState<ChemicalFormValues>(INITIAL_CHEMICAL_FORM);
  const [adjustingChemical, setAdjustingChemical] =
    useState<ProviderChemical | null>(null);
  const [stockForm, setStockForm] =
    useState<StockAdjustmentFormValues>(INITIAL_STOCK_FORM);
  const [savingAdjustment, setSavingAdjustment] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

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
  }, [revalidationVersion]);

  useEffect(() => {
    let cancelled = false;
    listMyProviderChemicals({
      darkroomId: chemicalDarkroomId || undefined,
      status: chemicalStatus || undefined,
      page: chemicalPage,
      pageSize: PAGE_SIZE,
    })
      .then((data) => {
        if (!cancelled) {
          setChemicalResult(data);
          setChemicalError("");
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setChemicalError(getChemicalErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setChemicalLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    chemicalPage,
    chemicalDarkroomId,
    chemicalStatus,
    chemicalReloadKey,
    revalidationVersion,
  ]);

  const deferredChemicalQuery = useDeferredValue(chemicalQuery);

  const darkrooms = useMemo(
    () => spaces.filter((space) => space.type.toUpperCase() === "DARKROOM"),
    [spaces],
  );

  const chemicalItems = useMemo(() => {
    const q = deferredChemicalQuery.trim().toLowerCase();
    const list = chemicalResult?.items ?? [];
    if (!q) return list;
    return list.filter((item) =>
      `${item.name} ${item.chemicalType} ${item.brand ?? ""} ${item.chemicalId}`
        .toLowerCase()
        .includes(q),
    );
  }, [chemicalResult, deferredChemicalQuery]);

  const lowStockCount = useMemo(
    () => (chemicalResult?.items ?? []).filter((item) => item.isLowStock).length,
    [chemicalResult],
  );

  async function openChemicalDetail(chemicalId: string) {
    setChemicalError("");
    try {
      setSelectedChemical(await getMyProviderChemical(chemicalId));
    } catch (err) {
      setChemicalError(getChemicalErrorMessage(err));
    }
  }

  function startCreateChemical() {
    setChemicalError("");
    setChemicalModalNotice("");
    setEditingChemical(null);
    setChemicalForm({ ...INITIAL_CHEMICAL_FORM });
    setChemicalModalVersion((v) => v + 1);
    setChemicalModalOpen(true);
  }

  function startEditChemical(item: ProviderChemical) {
    setChemicalError("");
    setChemicalModalNotice("");
    setEditingChemical(item);
    setChemicalForm({
      name: item.name,
      chemicalType: item.chemicalType,
      brand: item.brand ?? "",
      stockQuantity: String(item.stockQuantity),
      stockUnit: item.stockUnit,
      minimumStock: String(item.minimumStock),
      unitCost: item.unitCost != null ? String(item.unitCost) : "",
      unitSellingPrice:
        item.unitSellingPrice != null ? String(item.unitSellingPrice) : "",
      expiresOn: item.expiresOn ?? "",
      status: item.status.toUpperCase() === "INACTIVE" ? "INACTIVE" : "ACTIVE",
      statusNote: item.statusNote ?? "",
    });
    setChemicalModalVersion((v) => v + 1);
    setChemicalModalOpen(true);
  }

  async function handleSaveChemical(
    payload: ProviderChemicalRequest,
    imageOptions?: ChemicalModalImageOptions,
  ) {
    setSavingChemical(true);
    setChemicalError("");

    try {
      if (editingChemical) {
        let updated = await updateMyProviderChemical(
          editingChemical.chemicalId,
          payload,
        );
        if (imageOptions?.imageFile) {
          updated = await uploadMyProviderChemicalImage(
            editingChemical.chemicalId,
            imageOptions.imageFile,
          );
        } else if (imageOptions?.removeImage && editingChemical.imageUrl) {
          await deleteMyProviderChemicalImage(editingChemical.chemicalId);
          updated = { ...updated, imageUrl: null };
        }
        if (selectedChemical?.chemicalId === updated.chemicalId) {
          setSelectedChemical(updated);
        }
      } else {
        const created = await createMyProviderChemical(payload);
        if (imageOptions?.imageFile) {
          try {
            await uploadMyProviderChemicalImage(
              created.chemicalId,
              imageOptions.imageFile,
            );
          } catch (uploadErr) {
            setChemicalModalOpen(false);
            setChemicalReloadKey((key) => key + 1);
            setChemicalError(
              `Chemical created, but image upload failed: ${getChemicalErrorMessage(uploadErr)}`,
            );
            return;
          }
        }
      }

      if (!editingChemical && imageOptions?.keepOpen) {
        setChemicalForm((prev) => ({
          ...prev,
          name: "",
          brand: "",
          unitCost: "",
          unitSellingPrice: "",
          expiresOn: "",
          statusNote: "",
        }));
        setChemicalModalNotice(
          `Added "${payload.name}". Ready for the next chemical.`,
        );
        setChemicalModalVersion((v) => v + 1);
        setChemicalReloadKey((key) => key + 1);
      } else {
        setChemicalModalOpen(false);
        setEditingChemical(null);
        setChemicalModalNotice("");
        setChemicalReloadKey((key) => key + 1);
      }
    } catch (err) {
      setChemicalError(getChemicalErrorMessage(err));
    } finally {
      setSavingChemical(false);
    }
  }

  function startAdjustStock(item: ProviderChemical) {
    setChemicalError("");
    setAdjustingChemical(item);
    const defaultExpiry =
      item.expiresOn ||
      new Date(Date.now() + 180 * 86_400_000).toISOString().slice(0, 10);
    setStockForm({
      ...INITIAL_STOCK_FORM,
      unitCost: item.unitCost != null ? String(item.unitCost) : "",
      expiresOn: defaultExpiry,
    });
  }

  async function handleAdjustStock(
    input: ProviderChemicalStockAdjustmentRequest,
  ) {
    if (!adjustingChemical) return;

    setSavingAdjustment(true);
    setChemicalError("");

    try {
      const updated = await adjustMyProviderChemicalStock(
        adjustingChemical.chemicalId,
        input,
      );

      if (selectedChemical?.chemicalId === updated.chemicalId) {
        setSelectedChemical(updated);
      }

      setAdjustingChemical(null);
      setChemicalReloadKey((key) => key + 1);
    } catch (err) {
      setChemicalError(getChemicalErrorMessage(err));
    } finally {
      setSavingAdjustment(false);
    }
  }

  async function confirmDeleteChemical() {
    if (!pendingDeleteChemical) return;
    setDeletingChemical(true);
    setChemicalError("");
    try {
      await deleteMyProviderChemicalWithImage(pendingDeleteChemical.chemicalId);
      if (selectedChemical?.chemicalId === pendingDeleteChemical.chemicalId) {
        setSelectedChemical(null);
      }
      setPendingDeleteChemical(null);
      if ((chemicalResult?.items.length ?? 0) <= 1 && chemicalPage > 1) {
        setChemicalPage((p) => p - 1);
      } else {
        setChemicalReloadKey((k) => k + 1);
      }
    } catch (err) {
      setChemicalError(getChemicalErrorMessage(err));
    } finally {
      setDeletingChemical(false);
    }
  }

  return (
    <div className="mx-auto max-w-375">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <PageHeader
            eyebrow={messages.common.providerWorkspace}
            title={messages.nav.chemicals}
            description={
              locale === "vi"
                ? "Quản lý hóa chất phòng tối, tồn kho và hạn sử dụng."
                : "Manage darkroom chemical consumables, inventory levels, and expiration dates."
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

      <ChemicalSummaryCards
        totalItems={chemicalResult?.totalItems ?? 0}
        lowStockCount={lowStockCount}
        darkroomsCount={darkrooms.length}
      />

      {chemicalError && (
        <p
          role="alert"
          className="mt-4 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-4 py-3 text-sm text-[#9c4339]"
        >
          {chemicalError}
        </p>
      )}

      <section className="mt-4 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
        <ChemicalFiltersBar
          query={chemicalQuery}
          darkroomId={chemicalDarkroomId}
          status={chemicalStatus}
          darkrooms={darkrooms}
          onQueryChange={setChemicalQuery}
          onDarkroomChange={(value) => {
            setChemicalLoading(true);
            setChemicalDarkroomId(value);
            setChemicalPage(1);
          }}
          onStatusChange={(value) => {
            setChemicalLoading(true);
            setChemicalStatus(value);
            setChemicalPage(1);
          }}
          onAddClick={startCreateChemical}
          onImportClick={() => setImportModalOpen(true)}
          importButtonLabel={locale === "vi" ? "Nhập Excel" : "Import Excel"}
        />

        <ChemicalTable
          items={chemicalItems}
          loading={chemicalLoading}
          onView={(id) => void openChemicalDetail(id)}
          onAdjustStock={startAdjustStock}
          onEdit={startEditChemical}
          onDelete={setPendingDeleteChemical}
        />

        <div className="border-t border-[#e8e8e2] px-5 py-4">
          <Pagination
            currentPage={chemicalPage}
            totalItems={chemicalResult?.totalItems ?? 0}
            itemsPerPage={PAGE_SIZE}
            onPageChange={(nextPage) => {
              setChemicalLoading(true);
              setChemicalPage(nextPage);
            }}
          />
        </div>
      </section>

      {selectedChemical && (
        <ChemicalDetailsModal
          chemical={selectedChemical}
          onClose={() => setSelectedChemical(null)}
          onEdit={(item) => {
            setSelectedChemical(null);
            startEditChemical(item);
          }}
          onAdjustStock={(item) => {
            setSelectedChemical(null);
            startAdjustStock(item);
          }}
          onUpdated={(updated) => {
            setSelectedChemical(updated);
            setChemicalReloadKey((k) => k + 1);
          }}
        />
      )}

      {chemicalModalOpen && (
        <ChemicalModal
          key={`chemical-modal-${chemicalModalVersion}`}
          open={chemicalModalOpen}
          chemical={editingChemical}
          values={chemicalForm}
          error={chemicalError || undefined}
          notice={chemicalModalNotice || undefined}
          submitting={savingChemical}
          onChange={setChemicalForm}
          onClose={() => setChemicalModalOpen(false)}
          onSubmit={(payload, imageOptions) =>
            void handleSaveChemical(payload, imageOptions)
          }
        />
      )}

      {adjustingChemical && (
        <ChemicalStockAdjustmentModal
          chemical={adjustingChemical}
          values={stockForm}
          error={chemicalError || undefined}
          submitting={savingAdjustment}
          onChange={setStockForm}
          onClose={() => setAdjustingChemical(null)}
          onSubmit={(payload) => void handleAdjustStock(payload)}
        />
      )}

      {pendingDeleteChemical && (
        <ConfirmDeleteDialog
          title="Delete this chemical?"
          description={`“${pendingDeleteChemical.name}” will be permanently deleted. If it has stock movement or package history, set its status to INACTIVE instead.`}
          confirming={deletingChemical}
          error={chemicalError || undefined}
          onCancel={() => {
            if (!deletingChemical) {
              setPendingDeleteChemical(null);
              setChemicalError("");
            }
          }}
          onConfirm={() => void confirmDeleteChemical()}
        />
      )}

      <ExcelImportModal
        open={importModalOpen}
        locale={locale}
        title={
          locale === "vi"
            ? "Nhập danh sách Hóa chất từ Excel"
            : "Import Darkroom Chemicals from Excel"
        }
        description={
          locale === "vi"
            ? "Tải file mẫu .xlsx và điền danh sách hóa chất phòng tối. Lưu ý: nếu tồn kho đầu kỳ > 0 thì cột expiresOn phải là ngày còn hạn (YYYY-MM-DD)."
            : "Download the .xlsx template to bulk-add darkroom chemicals. Note: when stockQuantity > 0, expiresOn must be an unexpired date (YYYY-MM-DD)."
        }
        templateFilename="provider-chemicals-template.xlsx"
        columns={CHEMICAL_EXCEL_COLUMNS}
        parseRow={(raw) => parseChemicalExcelRow(raw)}
        importRow={async (item) => {
          await createMyProviderChemical(item);
        }}
        onClose={() => setImportModalOpen(false)}
        onCompleted={() => {
          setChemicalReloadKey((k) => k + 1);
        }}
      />
    </div>
  );
}
