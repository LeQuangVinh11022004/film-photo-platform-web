"use client";

import { useDeferredValue, useEffect, useMemo, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import axios from "axios";
import {
  CheckCircle2,
  Eye,
  Pencil,
  Play,
  Plus,
  Trash2,
  XCircle,
} from "lucide-react";
import { PageHeader } from "@/shared/components/PageHeader";
import { Pagination } from "@/shared/components/Pagination";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import {
  formatDisplayDate,
  formatDisplayDateTime,
  parseUtcIsoDate,
  utcIsoToVietnamDateTimeInput,
  vietnamDateTimeInputToUtcIso,
} from "@/shared/utils/scheduleTimezone";
import type { MaintenanceFormValues } from "@/features/provider-maintenance/components/MaintenanceModal";
import type { MaintenanceStatusAction } from "@/features/provider-maintenance/components/MaintenanceStatusActionModal";
import {
  getMyProviderEquipment,
  updateMyProviderEquipment,
  updateMyProviderEquipmentUnit,
} from "@/features/provider-equipment/api";
import {
  getMyProviderSpace,
  listMyProviderSpaces,
  updateMyProviderSpace,
} from "@/features/provider-space/api";
import type { ProviderSpace } from "@/features/provider-space";
import {
  createMyProviderMaintenance,
  deleteMyProviderMaintenance,
  getMyProviderMaintenanceById,
  listMyProviderMaintenance,
  updateMyProviderMaintenance,
} from "@/features/provider-maintenance/api";
import type {
  ProviderMaintenance,
  ProviderMaintenanceResourceType,
  ProviderMaintenanceStatus,
} from "@/features/provider-maintenance";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import {
  addError,
  dateTimeError,
  numberError,
  optionalText,
  requiredText,
  validationMessage,
} from "@/shared/utils/validation";
import type { PagedResponse } from "@/types";

const MaintenanceDetailsModal = dynamic(
  () =>
    import("@/features/provider-maintenance/components/MaintenanceDetailsModal").then(
      (m) => m.MaintenanceDetailsModal,
    ),
  { ssr: false },
);
const MaintenanceModal = dynamic(
  () =>
    import("@/features/provider-maintenance/components/MaintenanceModal").then(
      (m) => m.MaintenanceModal,
    ),
  { ssr: false },
);
const MaintenanceStatusActionModal = dynamic(
  () =>
    import("@/features/provider-maintenance/components/MaintenanceStatusActionModal").then(
      (m) => m.MaintenanceStatusActionModal,
    ),
  { ssr: false },
);

const pageSize = 5;
const fieldClassName =
  "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    return (
      data?.message ??
      (error.response
        ? "The request failed. Please try again."
        : "Cannot reach the backend. Check that the API is running.")
    );
  }
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

function formatPrice(value: number | null) {
  if (value == null) return "—";
  return `${value.toLocaleString("vi-VN")} VND`;
}

function maintenanceStatusTone(status: string) {
  const normalized = status.toUpperCase();
  if (normalized === "COMPLETED") return "bg-[#e5f0e8] text-[#39724b]";
  if (normalized === "IN_PROGRESS" || normalized === "SCHEDULED")
    return "bg-[#f8edd9] text-[#93651e]";
  return "bg-[#f5e4e1] text-[#a34d42]";
}

function toLocalDateTimeInput(isoString: string | null | undefined) {
  if (!isoString) return "";
  return utcIsoToVietnamDateTimeInput(isoString) ?? "";
}

export default function MaintenancePage() {
  const revalidationVersion = useApiRevalidationVersion();
  const { messages } = useProviderLanguage();
  const mt = messages.maintenance;

  const [spaces, setSpaces] = useState<ProviderSpace[]>([]);
  const [activeMaintenancesForPicker, setActiveMaintenancesForPicker] =
    useState<ProviderMaintenance[]>([]);
  const [pickerError, setPickerError] = useState("");

  const [maintenanceResult, setMaintenanceResult] =
    useState<PagedResponse<ProviderMaintenance> | null>(null);
  const [maintenanceLoading, setMaintenanceLoading] = useState(true);
  const [maintenanceError, setMaintenanceError] = useState("");
  const [maintenancePage, setMaintenancePage] = useState(1);
  const [maintenanceStatus, setMaintenanceStatus] = useState("");
  const [maintenanceQuery, setMaintenanceQuery] = useState("");
  const [maintenanceReloadKey, setMaintenanceReloadKey] = useState(0);
  const [selectedMaintenance, setSelectedMaintenance] =
    useState<ProviderMaintenance | null>(null);
  const [maintenanceModalOpen, setMaintenanceModalOpen] = useState(false);
  const [maintenanceModalVersion, setMaintenanceModalVersion] = useState(0);
  const [editingMaintenance, setEditingMaintenance] =
    useState<ProviderMaintenance | null>(null);
  const [savingMaintenance, setSavingMaintenance] = useState(false);
  const [pendingDeleteMaintenance, setPendingDeleteMaintenance] =
    useState<ProviderMaintenance | null>(null);
  const [deletingMaintenance, setDeletingMaintenance] = useState(false);
  const [maintenanceStatusActionTarget, setMaintenanceStatusActionTarget] =
    useState<{
      maintenance: ProviderMaintenance;
      action: MaintenanceStatusAction;
    } | null>(null);
  const [updatingMaintenanceStatus, setUpdatingMaintenanceStatus] =
    useState(false);
  const [maintenanceNowMs, setMaintenanceNowMs] = useState<number>(() =>
    Date.now(),
  );
  const [maintenanceForm, setMaintenanceForm] = useState<MaintenanceFormValues>({
    resourceType: "STUDIO",
    resourceId: "",
    maintenanceDate: "",
    completedAt: "",
    description: "",
    repairNote: "",
    status: "SCHEDULED",
    cost: "",
  });

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      listMyProviderSpaces({ page: 1, pageSize: 100 }),
      listMyProviderMaintenance({ status: "SCHEDULED", page: 1, pageSize: 100 }),
      listMyProviderMaintenance({ status: "IN_PROGRESS", page: 1, pageSize: 100 }),
    ]).then(([spaceResult, scheduledResult, inProgressResult]) => {
      if (cancelled) return;
      if (spaceResult.status === "fulfilled") setSpaces(spaceResult.value.items);
      const activeLogs: ProviderMaintenance[] = [];
      if (scheduledResult.status === "fulfilled")
        activeLogs.push(...scheduledResult.value.items);
      if (inProgressResult.status === "fulfilled")
        activeLogs.push(...inProgressResult.value.items);
      if (
        scheduledResult.status === "fulfilled" ||
        inProgressResult.status === "fulfilled"
      ) {
        setActiveMaintenancesForPicker(activeLogs);
      }
      setPickerError(
        spaceResult.status === "rejected"
          ? "Some resources could not be loaded for the picker. Refresh the page to retry."
          : "",
      );
    });
    return () => {
      cancelled = true;
    };
  }, [maintenanceReloadKey, revalidationVersion]);

  useEffect(() => {
    let cancelled = false;
    listMyProviderMaintenance({
      status: maintenanceStatus || undefined,
      page: maintenancePage,
      pageSize,
    })
      .then((data) => {
        if (!cancelled) {
          setMaintenanceResult(data);
          setMaintenanceError("");
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setMaintenanceError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setMaintenanceLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    maintenancePage,
    maintenanceStatus,
    maintenanceReloadKey,
    revalidationVersion,
  ]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setMaintenanceNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const deferredMaintenanceQuery = useDeferredValue(maintenanceQuery);

  const studios = useMemo(
    () => spaces.filter((space) => space.type.toUpperCase() === "STUDIO"),
    [spaces],
  );
  const darkrooms = useMemo(
    () => spaces.filter((space) => space.type.toUpperCase() === "DARKROOM"),
    [spaces],
  );
  const busyMaintenanceResourceIds = useMemo(() => {
    const ids = new Set<string>();
    for (const item of activeMaintenancesForPicker) {
      const normalized = item.status.toUpperCase();
      if (normalized !== "SCHEDULED" && normalized !== "IN_PROGRESS") continue;
      if (item.equipmentId) ids.add(item.equipmentId);
      if (item.studioId) ids.add(item.studioId);
      if (item.darkroomId) ids.add(item.darkroomId);
    }
    return ids;
  }, [activeMaintenancesForPicker]);

  const maintenanceItems = useMemo(() => {
    const q = deferredMaintenanceQuery.trim().toLowerCase();
    const list = maintenanceResult?.items ?? [];
    if (!q) return list;
    return list.filter((item) =>
      `${item.resourceName} ${item.resourceType} ${item.description} ${item.repairNote ?? ""} ${item.maintenanceId}`
        .toLowerCase()
        .includes(q),
    );
  }, [maintenanceResult, deferredMaintenanceQuery]);

  const scheduledCount = useMemo(
    () =>
      activeMaintenancesForPicker.filter(
        (m) => m.status.toUpperCase() === "SCHEDULED",
      ).length,
    [activeMaintenancesForPicker],
  );
  const inProgressCount = useMemo(
    () =>
      activeMaintenancesForPicker.filter(
        (m) => m.status.toUpperCase() === "IN_PROGRESS",
      ).length,
    [activeMaintenancesForPicker],
  );

  async function openMaintenanceDetail(maintenanceId: string) {
    setMaintenanceError("");
    try {
      setSelectedMaintenance(await getMyProviderMaintenanceById(maintenanceId));
    } catch (err) {
      setMaintenanceError(errorMessage(err));
    }
  }

  function getDefaultResourceForType(type: ProviderMaintenanceResourceType) {
    if (type === "DARKROOM") {
      return (
        darkrooms.find(
          (d) =>
            d.status.toUpperCase() === "INACTIVE" &&
            !busyMaintenanceResourceIds.has(d.spaceId),
        )?.spaceId ?? ""
      );
    }
    return (
      studios.find(
        (s) =>
          s.status.toUpperCase() === "INACTIVE" &&
          !busyMaintenanceResourceIds.has(s.spaceId),
      )?.spaceId ?? ""
    );
  }

  function startCreateMaintenance() {
    setMaintenanceError("");
    setEditingMaintenance(null);
    const hasEligibleStudio = studios.some(
      (s) =>
        s.status.toUpperCase() === "INACTIVE" &&
        !busyMaintenanceResourceIds.has(s.spaceId),
    );
    const hasEligibleDarkroom = darkrooms.some(
      (d) =>
        d.status.toUpperCase() === "INACTIVE" &&
        !busyMaintenanceResourceIds.has(d.spaceId),
    );
    const initialType: ProviderMaintenanceResourceType = hasEligibleStudio
      ? "STUDIO"
      : hasEligibleDarkroom
        ? "DARKROOM"
        : "STUDIO";
    setMaintenanceForm({
      resourceType: initialType,
      resourceId: getDefaultResourceForType(initialType),
      maintenanceDate: toLocalDateTimeInput(new Date().toISOString()),
      completedAt: "",
      description: "",
      repairNote: "",
      status: "SCHEDULED",
      cost: "",
    });
    setMaintenanceModalVersion((v) => v + 1);
    setMaintenanceModalOpen(true);
  }

  function startEditMaintenance(item: ProviderMaintenance) {
    setMaintenanceError("");
    setEditingMaintenance(item);
    const normalizedType: ProviderMaintenanceResourceType =
      item.resourceType.toUpperCase() === "STUDIO"
        ? "STUDIO"
        : item.resourceType.toUpperCase() === "DARKROOM"
          ? "DARKROOM"
          : "EQUIPMENT";
    setMaintenanceForm({
      resourceType: normalizedType,
      resourceId: item.equipmentId ?? item.studioId ?? item.darkroomId ?? "",
      maintenanceDate: toLocalDateTimeInput(item.maintenanceDate),
      completedAt: toLocalDateTimeInput(item.completedAt),
      description: item.description,
      repairNote: item.repairNote ?? "",
      status: (["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"].includes(
        item.status.toUpperCase(),
      )
        ? item.status.toUpperCase()
        : "SCHEDULED") as ProviderMaintenanceStatus,
      cost: item.cost != null ? String(item.cost) : "",
    });
    setMaintenanceModalVersion((v) => v + 1);
    setMaintenanceModalOpen(true);
  }

  async function handleSaveMaintenance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMaintenanceError("");

    const errors: Record<string, string> = {};
    if (!editingMaintenance) {
      addError(
        errors,
        "resourceId",
        requiredText(maintenanceForm.resourceId, "Resource"),
      );
    }
    addError(
      errors,
      "maintenanceDate",
      dateTimeError(maintenanceForm.maintenanceDate, "Maintenance date", {
        required: true,
      }),
    );
    addError(
      errors,
      "completedAt",
      dateTimeError(maintenanceForm.completedAt, "Completed at"),
    );
    addError(
      errors,
      "description",
      requiredText(maintenanceForm.description, "Description", {
        min: 2,
        max: 4000,
      }),
    );
    addError(
      errors,
      "status",
      ["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"].includes(
        maintenanceForm.status,
      )
        ? ""
        : "Select a valid status.",
    );
    addError(
      errors,
      "cost",
      numberError(maintenanceForm.cost, "Cost", { min: 0, max: 999999999 }),
    );
    addError(
      errors,
      "repairNote",
      optionalText(maintenanceForm.repairNote, "Repair note", 4000),
    );
    if (
      maintenanceForm.completedAt &&
      maintenanceForm.maintenanceDate &&
      maintenanceForm.completedAt < maintenanceForm.maintenanceDate
    ) {
      addError(
        errors,
        "completedAt",
        "Completed at must be on or after the maintenance date.",
      );
    }
    const validationError = validationMessage(errors);
    if (validationError) {
      setMaintenanceError(validationError);
      return;
    }

    setSavingMaintenance(true);
    try {
      const parsedDate = vietnamDateTimeInputToUtcIso(
        maintenanceForm.maintenanceDate,
      );
      const parsedCost =
        maintenanceForm.cost.trim() === ""
          ? null
          : Number(maintenanceForm.cost);

      if (editingMaintenance) {
        const updated = await updateMyProviderMaintenance(
          editingMaintenance.maintenanceId,
          {
            maintenanceDate: parsedDate,
            completedAt: maintenanceForm.completedAt
              ? vietnamDateTimeInputToUtcIso(maintenanceForm.completedAt)
              : null,
            description: maintenanceForm.description.trim(),
            repairNote: maintenanceForm.repairNote.trim() || null,
            status: maintenanceForm.status,
            cost: parsedCost,
          },
        );
        if (selectedMaintenance?.maintenanceId === updated.maintenanceId) {
          setSelectedMaintenance(updated);
        }
      } else {
        await createMyProviderMaintenance({
          studioId:
            maintenanceForm.resourceType === "STUDIO"
              ? maintenanceForm.resourceId
              : null,
          darkroomId:
            maintenanceForm.resourceType === "DARKROOM"
              ? maintenanceForm.resourceId
              : null,
          equipmentId: null,
          maintenanceDate: parsedDate,
          description: maintenanceForm.description.trim(),
          repairNote: maintenanceForm.repairNote.trim() || null,
          status: maintenanceForm.status,
          cost: parsedCost,
        });
      }
      setMaintenanceModalOpen(false);
      setEditingMaintenance(null);
      setMaintenanceReloadKey((k) => k + 1);
    } catch (err) {
      setMaintenanceError(errorMessage(err));
    } finally {
      setSavingMaintenance(false);
    }
  }

  async function handleMaintenanceStatusAction(repairNote: string | null) {
    if (!maintenanceStatusActionTarget) return;
    const { maintenance, action } = maintenanceStatusActionTarget;
    const nextStatus: ProviderMaintenanceStatus =
      action === "start"
        ? "IN_PROGRESS"
        : action === "complete"
          ? "COMPLETED"
          : "CANCELLED";

    setUpdatingMaintenanceStatus(true);
    setMaintenanceError("");
    try {
      const nowIso = new Date().toISOString();
      const maintMs = Date.parse(maintenance.maintenanceDate);
      const safeCompletedAt =
        nextStatus === "COMPLETED"
          ? Number.isFinite(maintMs) && maintMs > Date.now()
            ? maintenance.maintenanceDate
            : nowIso
          : null;

      const updated = await updateMyProviderMaintenance(
        maintenance.maintenanceId,
        {
          maintenanceDate: maintenance.maintenanceDate,
          completedAt: safeCompletedAt,
          description: maintenance.description,
          repairNote:
            action === "start" ? maintenance.repairNote ?? null : repairNote,
          status: nextStatus,
          cost: maintenance.cost,
        },
      );

      if (maintenance.equipmentId) {
        const eqItem = await getMyProviderEquipment(maintenance.equipmentId);
        const units = eqItem.units ?? [];
        const matchedUnit =
          (maintenance.equipmentUnitId
            ? units.find((u) => u.unitId === maintenance.equipmentUnitId)
            : undefined) ?? (units.length === 1 ? units[0] : undefined);
        const nextEqStatus =
          action === "start"
            ? (matchedUnit?.status ?? eqItem.status ?? "ACTIVE").toUpperCase() === "ACTIVE"
              ? "ACTIVE"
              : "INACTIVE"
            : "ACTIVE";
        const nextCondition = action === "start" ? "UNDER_MAINTENANCE" : "GOOD";

        if (matchedUnit) {
          await updateMyProviderEquipmentUnit(
            eqItem.equipmentId,
            matchedUnit.unitId,
            {
              serialNumber: matchedUnit.serialNumber ?? eqItem.serialNumber ?? "",
              status: nextEqStatus,
              conditionStatus: nextCondition,
              statusNote: matchedUnit.statusNote ?? eqItem.statusNote ?? null,
            },
          );
        } else if (units.length <= 1) {
          await updateMyProviderEquipment(eqItem.equipmentId, {
            equipmentType: eqItem.equipmentType,
            name: eqItem.name,
            category: eqItem.category,
            serialNumber: eqItem.serialNumber ?? "",
            variant: eqItem.variant ?? null,
            description: eqItem.description ?? null,
            specificationsJson: eqItem.specificationsJson ?? null,
            rentalPrice: eqItem.rentalPrice ?? null,
            status: nextEqStatus,
            conditionStatus: nextCondition,
            statusNote: eqItem.statusNote ?? null,
          });
        }
      } else if (maintenance.spaceId || maintenance.studioId || maintenance.darkroomId) {
        const targetSpaceId = maintenance.spaceId ?? maintenance.studioId ?? maintenance.darkroomId!;
        const spaceItem = await getMyProviderSpace(targetSpaceId);
        await updateMyProviderSpace(spaceItem.spaceId, {
          name: spaceItem.name,
          type: spaceItem.type,
          description: spaceItem.description,
          address: spaceItem.address,
          capacity: spaceItem.capacity,
          hourlyRate: spaceItem.hourlyRate,
          status:
            action === "start"
              ? spaceItem.status.toUpperCase() === "ACTIVE"
                ? "ACTIVE"
                : "INACTIVE"
              : "ACTIVE",
          conditionStatus:
            action === "start" ? "UNDER_MAINTENANCE" : "GOOD",
          statusNote: spaceItem.statusNote ?? null,
          details: spaceItem.details,
        });
      }

      if (selectedMaintenance?.maintenanceId === updated.maintenanceId) {
        setSelectedMaintenance(updated);
      }
      setMaintenanceStatusActionTarget(null);
      setMaintenanceNowMs(Date.now());
      setMaintenanceReloadKey((k) => k + 1);
    } catch (err) {
      setMaintenanceError(errorMessage(err));
    } finally {
      setUpdatingMaintenanceStatus(false);
    }
  }

  async function confirmDeleteMaintenance() {
    if (!pendingDeleteMaintenance) return;
    setDeletingMaintenance(true);
    setMaintenanceError("");
    try {
      await deleteMyProviderMaintenance(pendingDeleteMaintenance.maintenanceId);
      if (
        selectedMaintenance?.maintenanceId ===
        pendingDeleteMaintenance.maintenanceId
      ) {
        setSelectedMaintenance(null);
      }
      setPendingDeleteMaintenance(null);
      if ((maintenanceResult?.items.length ?? 0) <= 1 && maintenancePage > 1) {
        setMaintenancePage((p) => p - 1);
      } else {
        setMaintenanceReloadKey((k) => k + 1);
      }
    } catch (err) {
      setMaintenanceError(errorMessage(err));
    } finally {
      setDeletingMaintenance(false);
    }
  }

  return (
    <div className="mx-auto max-w-375">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <PageHeader
            eyebrow={messages.common.providerWorkspace}
            title={mt.title}
            description={mt.description}
          />
          {pickerError && (
            <p
              role="alert"
              className="mb-4 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-4 py-3 text-sm text-[#9c4339]">
              {pickerError}
            </p>
          )}
        </div>
      </div>

      <section
        aria-label="Maintenance summary"
        className="mt-3 grid gap-3 sm:grid-cols-3">
        {[
          {
            label: "Total maintenance logs",
            value: String(maintenanceResult?.totalItems ?? 0),
            helper: "Across your studios, darkrooms, and equipment",
          },
          {
            label: "Scheduled",
            value: String(scheduledCount),
            helper: "Upcoming maintenance awaiting start",
          },
          {
            label: "In progress",
            value: String(inProgressCount),
            helper: "Currently under maintenance",
          },
        ].map((metric) => (
          <article
            key={metric.label}
            className="rounded-lg border border-[#e0e0da] bg-white p-4">
            <p className="text-sm text-[#686a64]">{metric.label}</p>
            <p className="mt-2 text-2xl font-semibold text-[#20221f]">
              {metric.value}
            </p>
            <p className="mt-1 text-xs text-[#6e7069]">{metric.helper}</p>
          </article>
        ))}
      </section>

      {maintenanceError && (
        <p
          role="alert"
          className="mt-4 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-4 py-3 text-sm text-[#9c4339]">
          {maintenanceError}
        </p>
      )}

      <section className="mt-4 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:px-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#20221f]">
                Maintenance Schedule
              </h2>
              <p className="mt-1 text-sm text-[#64665f]">
                {maintenanceResult?.totalItems ?? 0} total logs
              </p>
            </div>
            <button
              type="button"
              onClick={startCreateMaintenance}
              disabled={spaces.length === 0}
              className="inline-flex h-9 w-fit items-center gap-2 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white hover:bg-[#2f603e] disabled:opacity-50">
              <Plus size={16} /> Schedule maintenance
            </button>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <input
              value={maintenanceQuery}
              onChange={(event) => setMaintenanceQuery(event.target.value)}
              placeholder="Search resource, description, repair note..."
              aria-label="Search maintenance logs"
              className={fieldClassName}
            />
            <select
              value={maintenanceStatus}
              onChange={(event) => {
                setMaintenanceLoading(true);
                setMaintenanceStatus(event.target.value);
                setMaintenancePage(1);
              }}
              aria-label="Filter maintenance status"
              className={fieldClassName}>
              <option value="">All statuses</option>
              <option value="SCHEDULED">SCHEDULED</option>
              <option value="IN_PROGRESS">IN_PROGRESS</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-220 border-collapse text-left">
            <thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
              <tr>
                <th className="px-5 py-3">Resource</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Maintenance Date</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Cost</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eeeeea]">
              {maintenanceLoading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-12 text-center text-sm text-[#64665f]">
                    Loading maintenance logs…
                  </td>
                </tr>
              ) : (
                maintenanceItems.map((item) => {
                  const normalizedStatus = item.status.toUpperCase();
                  const maintenanceDateMs =
                    parseUtcIsoDate(item.maintenanceDate)?.getTime() ??
                    Number.POSITIVE_INFINITY;
                  const isMaintenanceDue =
                    normalizedStatus === "SCHEDULED" &&
                    maintenanceDateMs <= maintenanceNowMs;
                  const isInProgress = normalizedStatus === "IN_PROGRESS";
                  return (
                    <tr
                      key={item.maintenanceId}
                      className="transition-colors hover:bg-[#fcfcfa]">
                      <td className="px-5 py-3.5">
                        <p className="text-sm font-semibold text-[#292b27]">
                          {item.resourceName}
                        </p>
                        <p
                          className="mt-0.5 font-mono text-xs text-[#64665f]"
                          title={item.maintenanceId}>
                          #{item.maintenanceId.slice(0, 8)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-[#686a64]">
                        {item.resourceType}
                      </td>
                      <td className="px-4 py-3.5 text-sm text-[#686a64]">
                        <p className="whitespace-nowrap">
                          {formatDisplayDateTime(item.maintenanceDate)}
                        </p>
                        {item.completedAt && (
                          <p className="whitespace-nowrap text-xs text-[#39724b]">
                            Done: {formatDisplayDate(item.completedAt)}
                          </p>
                        )}
                      </td>
                      <td className="max-w-xs px-4 py-3.5 text-sm text-[#686a64]">
                        <p className="truncate">{item.description}</p>
                        {item.repairNote && (
                          <p className="truncate text-xs text-[#6e7069]">
                            Note: {item.repairNote}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-sm text-[#686a64]">
                        {formatPrice(item.cost)}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${maintenanceStatusTone(item.status)}`}>
                          {item.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex justify-end gap-1">
                          {isMaintenanceDue && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setMaintenanceError("");
                                  setMaintenanceStatusActionTarget({
                                    maintenance: item,
                                    action: "start",
                                  });
                                }}
                                title="Start maintenance (IN_PROGRESS)"
                                aria-label={`Start maintenance for ${item.resourceName}`}
                                className="flex h-8 w-8 items-center justify-center rounded-md text-[#93651e] hover:bg-[#f8edd9]">
                                <Play size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setMaintenanceError("");
                                  setMaintenanceStatusActionTarget({
                                    maintenance: item,
                                    action: "cancel",
                                  });
                                }}
                                title="Cancel maintenance"
                                aria-label={`Cancel maintenance for ${item.resourceName}`}
                                className="flex h-8 w-8 items-center justify-center rounded-md text-[#a34d42] hover:bg-[#fbefed]">
                                <XCircle size={15} />
                              </button>
                            </>
                          )}
                          {isInProgress && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setMaintenanceError("");
                                  setMaintenanceStatusActionTarget({
                                    maintenance: item,
                                    action: "complete",
                                  });
                                }}
                                title="Complete maintenance"
                                aria-label={`Complete maintenance for ${item.resourceName}`}
                                className="flex h-8 w-8 items-center justify-center rounded-md text-[#39724b] hover:bg-[#e5f0e8]">
                                <CheckCircle2 size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setMaintenanceError("");
                                  setMaintenanceStatusActionTarget({
                                    maintenance: item,
                                    action: "cancel",
                                  });
                                }}
                                title="Cancel maintenance"
                                aria-label={`Cancel maintenance for ${item.resourceName}`}
                                className="flex h-8 w-8 items-center justify-center rounded-md text-[#a34d42] hover:bg-[#fbefed]">
                                <XCircle size={15} />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              void openMaintenanceDetail(item.maintenanceId)
                            }
                            title="View details"
                            aria-label={`View maintenance details for ${item.resourceName}`}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-[#39724b] hover:bg-[#e5f0e8]">
                            <Eye size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditMaintenance(item)}
                            title="Edit maintenance"
                            aria-label={`Edit maintenance for ${item.resourceName}`}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-[#555750] hover:bg-[#f0f0ec]">
                            <Pencil size={15} />
                          </button>
                          {normalizedStatus !== "SCHEDULED" &&
                            normalizedStatus !== "IN_PROGRESS" && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingDeleteMaintenance(item)
                                }
                                title="Delete maintenance"
                                aria-label={`Delete maintenance for ${item.resourceName}`}
                                className="flex h-8 w-8 items-center justify-center rounded-md text-[#a34d42] hover:bg-[#fbefed]">
                                <Trash2 size={15} />
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
              {!maintenanceLoading && maintenanceItems.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-12 text-center text-sm text-[#64665f]">
                    No maintenance logs found for these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-[#e8e8e2] px-5 py-4">
          <Pagination
            currentPage={maintenancePage}
            totalItems={maintenanceResult?.totalItems ?? 0}
            itemsPerPage={pageSize}
            onPageChange={(next) => {
              setMaintenanceLoading(true);
              setMaintenancePage(next);
            }}
          />
        </div>
      </section>

      {selectedMaintenance && !maintenanceModalOpen && (
        <MaintenanceDetailsModal
          maintenance={selectedMaintenance}
          onClose={() => setSelectedMaintenance(null)}
          onEdit={(item) => startEditMaintenance(item)}
        />
      )}

      {maintenanceModalOpen && (
        <MaintenanceModal
          key={`maintenance-modal-${maintenanceModalVersion}`}
          open={maintenanceModalOpen}
          maintenance={editingMaintenance}
          values={maintenanceForm}
          studios={studios}
          darkrooms={darkrooms}
          busyResourceIds={busyMaintenanceResourceIds}
          error={maintenanceError || undefined}
          submitting={savingMaintenance}
          getDefaultResourceForType={getDefaultResourceForType}
          onChange={setMaintenanceForm}
          onClose={() => setMaintenanceModalOpen(false)}
          onSubmit={(event) => void handleSaveMaintenance(event)}
        />
      )}

      {maintenanceStatusActionTarget && (
        <MaintenanceStatusActionModal
          key={`maintenance-action-${maintenanceStatusActionTarget.maintenance.maintenanceId}-${maintenanceStatusActionTarget.action}`}
          maintenance={maintenanceStatusActionTarget.maintenance}
          action={maintenanceStatusActionTarget.action}
          submitting={updatingMaintenanceStatus}
          error={maintenanceError || undefined}
          onClose={() => {
            if (!updatingMaintenanceStatus) {
              setMaintenanceStatusActionTarget(null);
              setMaintenanceError("");
            }
          }}
          onConfirm={(note) => void handleMaintenanceStatusAction(note)}
        />
      )}

      {pendingDeleteMaintenance && (
        <ConfirmDeleteDialog
          title="Delete this maintenance record?"
          description={`Maintenance log for “${pendingDeleteMaintenance.resourceName}” will be permanently deleted.`}
          confirming={deletingMaintenance}
          error={maintenanceError || undefined}
          onCancel={() => {
            if (!deletingMaintenance) {
              setPendingDeleteMaintenance(null);
              setMaintenanceError("");
            }
          }}
          onConfirm={() => void confirmDeleteMaintenance()}
        />
      )}
    </div>
  );
}
