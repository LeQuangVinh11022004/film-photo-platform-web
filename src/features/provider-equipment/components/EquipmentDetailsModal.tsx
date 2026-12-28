"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import axios from "axios";
import { Ban, ImagePlus, Link2, Pencil, Plus, RotateCcw, Trash2, X } from "lucide-react";
import type {
  ProviderEquipment,
  ProviderEquipmentAssignment,
  ProviderEquipmentConditionStatus,
  ProviderEquipmentStatus,
  ProviderEquipmentUnit,
} from "@/features/provider-equipment";
import {
  addMyProviderEquipmentImage,
  addMyProviderEquipmentUnit,
  assignMyProviderEquipmentUnitToSpace,
  deleteMyProviderEquipmentImage,
  deleteMyProviderEquipmentImageById,
  deleteMyProviderEquipmentUnit,
  deleteMyProviderEquipmentWithImages,
  getMyProviderEquipmentUnit,
  listMyProviderEquipmentAssignments,
  listMyProviderEquipmentUnits,
  removeMyProviderEquipmentUnitFromSpace,
  updateMyProviderEquipmentUnit,
} from "@/features/provider-equipment/api";
import { listMyProviderSpaces } from "@/features/provider-space/api";
import type { ProviderSpace } from "@/features/provider-space";
import {
  formatVndPrice,
  getConditionTone,
  getStatusTone,
} from "@/features/provider-equipment/utils";
import { ResolvedImage } from "@/shared/components/ResolvedImage";
import { Button, ModalActions } from "@/shared/components/Button";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";

type Props = {
  equipment: ProviderEquipment | null;
  onClose: () => void;
  onEdit: (equipment: ProviderEquipment) => void;
  onManageAvailability?: (equipment: ProviderEquipment) => void;
  onUpdated?: (equipment: ProviderEquipment) => void;
};

function errorMessage(error: unknown, fallback = "Action failed. Please try again.") {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    return data?.message ?? fallback;
  }
  if (error instanceof Error) return error.message;
  return fallback;
}

function normalizeStatus(value?: string): ProviderEquipmentStatus {
  return value?.toUpperCase() === "INACTIVE" ? "INACTIVE" : "ACTIVE";
}

function normalizeCondition(value?: string): ProviderEquipmentConditionStatus {
  const upper = value?.toUpperCase();
  if (
    upper === "GOOD" ||
    upper === "NEEDS_REPAIR" ||
    upper === "DAMAGED" ||
    upper === "UNDER_MAINTENANCE"
  ) {
    return upper;
  }
  return "GOOD";
}

type ParsedSpecifications =
  | { kind: "empty" }
  | { kind: "entries"; items: Array<{ label: string; value: string }> }
  | { kind: "text"; text: string };

function formatSpecLabel(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (!trimmed) return "";
  const spaced = trimmed.includes(" ")
    ? trimmed
    : trimmed
        .replace(/[_-]+/g, " ")
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/\s+/g, " ")
        .trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function parseSpecifications(raw: string | null | undefined): ParsedSpecifications {
  if (!raw || !raw.trim()) return { kind: "empty" };
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const items = Object.entries(parsed as Record<string, unknown>)
        .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== "")
        .map(([k, v]) => ({
          label: formatSpecLabel(k),
          value: Array.isArray(v) ? v.map(String).join(", ") : String(v).trim(),
        }));
      if (items.length > 0) return { kind: "entries", items };
      return { kind: "empty" };
    }
  } catch {
    // Plain text specifications
  }
  return { kind: "text", text: raw.trim() };
}

const inputClassName =
  "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none transition-colors focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

type UnitDeactivateCondition = Exclude<ProviderEquipmentConditionStatus, "GOOD">;

const DEACTIVATE_CONDITIONS: Array<{
  value: UnitDeactivateCondition;
  label: string;
}> = [
  { value: "UNDER_MAINTENANCE", label: "Under maintenance" },
  { value: "NEEDS_REPAIR", label: "Needs repair" },
  { value: "DAMAGED", label: "Damaged" },
];

export function EquipmentDetailsModal({
  equipment,
  onClose,
  onEdit,
  onManageAvailability,
  onUpdated,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState("");

  // Unit actions state
  const [unitError, setUnitError] = useState("");
  const [addingUnit, setAddingUnit] = useState(false);
  const [newSerial, setNewSerial] = useState("");
  const [creatingUnit, setCreatingUnit] = useState(false);

  const [editingUnit, setEditingUnit] = useState<ProviderEquipmentUnit | null>(null);
  const [editSerial, setEditSerial] = useState("");
  const [editStatus, setEditStatus] = useState<ProviderEquipmentStatus>("ACTIVE");
  const [editCondition, setEditCondition] =
    useState<ProviderEquipmentConditionStatus>("GOOD");
  const [editStatusNote, setEditStatusNote] = useState("");
  const [savingUnit, setSavingUnit] = useState(false);

  const [deactivatingUnit, setDeactivatingUnit] =
    useState<ProviderEquipmentUnit | null>(null);
  const [deactivateCondition, setDeactivateCondition] =
    useState<UnitDeactivateCondition>("UNDER_MAINTENANCE");
  const [deactivateNote, setDeactivateNote] = useState("");
  const [deactivatingBusy, setDeactivatingBusy] = useState(false);

  const [deletingUnit, setDeletingUnit] = useState<ProviderEquipmentUnit | null>(
    null,
  );
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Space assignments state
  const [spaces, setSpaces] = useState<ProviderSpace[]>([]);
  const [assignments, setAssignments] = useState<ProviderEquipmentAssignment[]>(
    [],
  );
  const [assigningUnit, setAssigningUnit] =
    useState<ProviderEquipmentUnit | null>(null);
  const [assignSpaceId, setAssignSpaceId] = useState("");
  const [assignIncludedInRate, setAssignIncludedInRate] = useState(false);
  const [assignOverridePrice, setAssignOverridePrice] = useState("");
  const [assignBusy, setAssignBusy] = useState(false);
  const [assignError, setAssignError] = useState("");

  const distinctEquipmentIds = useMemo(() => {
    if (!equipment) return [] as string[];
    const ids = new Set<string>([equipment.equipmentId]);
    for (const u of equipment.units ?? []) {
      if (u.equipmentId) ids.add(u.equipmentId);
    }
    return Array.from(ids);
  }, [equipment]);

  const distinctIdsKey = distinctEquipmentIds.join(",");

  useEffect(() => {
    if (!distinctIdsKey) return;
    const ids = distinctIdsKey.split(",").filter(Boolean);
    let cancelled = false;
    Promise.all([
      listMyProviderSpaces({ page: 1, pageSize: 100 }),
      Promise.all(
        ids.map((id) => listMyProviderEquipmentAssignments(id).catch(() => [])),
      ),
    ])
      .then(([spaceRes, assignedLists]) => {
        if (cancelled) return;
        setSpaces(spaceRes.items);
        setAssignments(assignedLists.flat());
      })
      .catch(() => {
        // Ignore background picker load failure; user can retry in sub-modal
      });
    return () => {
      cancelled = true;
    };
  }, [distinctIdsKey]);

  const assignmentByUnitId = useMemo(
    () => new Map(assignments.map((row) => [row.unitId, row])),
    [assignments],
  );

  if (!equipment) return null;

  async function reloadAssignments() {
    const lists = await Promise.all(
      distinctEquipmentIds.map((id) =>
        listMyProviderEquipmentAssignments(id).catch(() => []),
      ),
    );
    setAssignments(lists.flat());
  }

  function startAssignUnit(unit: ProviderEquipmentUnit) {
    const current = assignmentByUnitId.get(unit.unitId);
    setAssignError("");
    setAssigningUnit(unit);
    setAssignSpaceId(current?.spaceId ?? spaces[0]?.spaceId ?? "");
    setAssignIncludedInRate(current?.isIncludedInSpaceRate ?? false);
    setAssignOverridePrice(
      current?.overrideRentalPrice != null
        ? String(current.overrideRentalPrice)
        : "",
    );
  }

  async function handleSaveUnitAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!equipment || !assigningUnit || !assignSpaceId || assignBusy) return;
    const targetEquipmentId = assigningUnit.equipmentId ?? equipment.equipmentId;
    const current = assignmentByUnitId.get(assigningUnit.unitId);
    const parsedOverride =
      assignOverridePrice.trim() === "" ? null : Number(assignOverridePrice);
    if (
      parsedOverride !== null &&
      (!Number.isFinite(parsedOverride) || parsedOverride < 0)
    ) {
      setAssignError("Override rental price must be zero or greater.");
      return;
    }

    setAssignBusy(true);
    setAssignError("");
    try {
      // Backend enforces 1 space per physical unit; unassign previous space if switching
      if (current && current.spaceId !== assignSpaceId) {
        await removeMyProviderEquipmentUnitFromSpace(
          targetEquipmentId,
          assigningUnit.unitId,
          current.spaceId,
        );
      }
      await assignMyProviderEquipmentUnitToSpace(
        targetEquipmentId,
        assigningUnit.unitId,
        assignSpaceId,
        {
          isIncludedInSpaceRate: assignIncludedInRate,
          overrideRentalPrice: assignIncludedInRate ? null : parsedOverride,
        },
      );
      await reloadAssignments();
      setAssigningUnit(null);
    } catch (err) {
      setAssignError(errorMessage(err, "Could not update space assignment."));
    } finally {
      setAssignBusy(false);
    }
  }

  async function handleUnassignUnit() {
    if (!equipment || !assigningUnit || assignBusy) return;
    const current = assignmentByUnitId.get(assigningUnit.unitId);
    if (!current) return;
    const targetEquipmentId = assigningUnit.equipmentId ?? equipment.equipmentId;
    setAssignBusy(true);
    setAssignError("");
    try {
      await removeMyProviderEquipmentUnitFromSpace(
        targetEquipmentId,
        assigningUnit.unitId,
        current.spaceId,
      );
      await reloadAssignments();
      setAssigningUnit(null);
    } catch (err) {
      setAssignError(errorMessage(err, "Could not remove space assignment."));
    } finally {
      setAssignBusy(false);
    }
  }

  const galleryImages = equipment.images ?? [];
  const unitList: ProviderEquipmentUnit[] =
    equipment.units !== undefined
      ? equipment.units
      : [
          {
            unitId: equipment.unitId ?? equipment.equipmentId,
            serialNumber: equipment.serialNumber,
            status: equipment.status,
            conditionStatus: equipment.conditionStatus,
            statusNote: equipment.statusNote,
          },
        ];

  async function handleUploadImages(files: FileList | null) {
    if (!files || files.length === 0 || !equipment) return;
    setImageBusy(true);
    setImageError("");
    try {
      let latest = equipment;
      for (const file of Array.from(files)) {
        latest = await addMyProviderEquipmentImage(equipment.equipmentId, file);
      }
      onUpdated?.(latest);
    } catch (err) {
      setImageError(errorMessage(err, "Image upload failed. Please try again."));
    } finally {
      setImageBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleDeleteImageById(imageId: string) {
    if (!equipment) return;
    setImageBusy(true);
    setImageError("");
    try {
      const updated = await deleteMyProviderEquipmentImageById(
        equipment.equipmentId,
        imageId,
      );
      onUpdated?.(updated);
    } catch (err) {
      setImageError(errorMessage(err, "Image removal failed. Please try again."));
    } finally {
      setImageBusy(false);
    }
  }

  async function handleDeleteLegacyImage() {
    if (!equipment) return;
    setImageBusy(true);
    setImageError("");
    try {
      await deleteMyProviderEquipmentImage(equipment.equipmentId);
      onUpdated?.({ ...equipment, imageUrl: null });
    } catch (err) {
      setImageError(errorMessage(err, "Image removal failed. Please try again."));
    } finally {
      setImageBusy(false);
    }
  }

  function startAddUnit() {
    setUnitError("");
    setNewSerial("");
    setAddingUnit(true);
  }

  async function handleCreateUnit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!equipment) return;
    const trimmedSerial = newSerial.trim().toUpperCase();
    if (trimmedSerial.length < 2 || trimmedSerial.length > 100) {
      setUnitError("Serial number must be between 2 and 100 characters.");
      return;
    }
    if (
      unitList.some(
        (u) => (u.serialNumber ?? "").trim().toUpperCase() === trimmedSerial,
      )
    ) {
      setUnitError(`Serial number "${trimmedSerial}" already exists in this equipment.`);
      return;
    }

    setCreatingUnit(true);
    setUnitError("");
    try {
      await addMyProviderEquipmentUnit(equipment.equipmentId, {
        serialNumber: trimmedSerial,
        status: "ACTIVE",
        conditionStatus: "GOOD",
        statusNote: null,
      });
      const freshPrimaryUnits = await listMyProviderEquipmentUnits(
        equipment.equipmentId,
      );
      const siblingUnits = unitList.filter(
        (u) => u.equipmentId && u.equipmentId !== equipment.equipmentId,
      );
      const nextUnits = [
        ...freshPrimaryUnits.map((u) => ({
          ...u,
          equipmentId: equipment.equipmentId,
        })),
        ...siblingUnits,
      ];

      setAddingUnit(false);
      setNewSerial("");
      onUpdated?.({
        ...equipment,
        units: nextUnits,
      });
    } catch (err) {
      setUnitError(errorMessage(err, "Could not add serial unit. Please try again."));
    } finally {
      setCreatingUnit(false);
    }
  }

  function startEditUnit(unit: ProviderEquipmentUnit) {
    setUnitError("");
    setEditingUnit(unit);
    setEditSerial(unit.serialNumber ?? "");
    setEditStatus(normalizeStatus(unit.status));
    setEditCondition(normalizeCondition(unit.conditionStatus));
    setEditStatusNote(unit.statusNote ?? "");
    if (equipment) {
      const targetEqId = unit.equipmentId ?? equipment.equipmentId;
      void getMyProviderEquipmentUnit(targetEqId, unit.unitId)
        .then((latest) => {
          setEditSerial(latest.serialNumber ?? "");
          setEditStatus(normalizeStatus(latest.status));
          setEditCondition(normalizeCondition(latest.conditionStatus));
          setEditStatusNote(latest.statusNote ?? "");
        })
        .catch(() => undefined);
    }
  }

  async function handleSaveUnitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!equipment || !editingUnit) return;
    const trimmedSerial = editSerial.trim().toUpperCase();
    if (trimmedSerial.length < 2 || trimmedSerial.length > 100) {
      setUnitError("Serial number must be between 2 and 100 characters.");
      return;
    }
    const targetEquipmentId = editingUnit.equipmentId ?? equipment.equipmentId;
    setSavingUnit(true);
    setUnitError("");
    try {
      const effectiveStatus: ProviderEquipmentStatus =
        editCondition !== "GOOD" ? "INACTIVE" : editStatus;
      const updated = await updateMyProviderEquipmentUnit(
        targetEquipmentId,
        editingUnit.unitId,
        {
          serialNumber: trimmedSerial,
          status: effectiveStatus,
          conditionStatus: editCondition,
          statusNote: editStatusNote.trim() || null,
        },
      );
      const nextUnits = unitList.map((u) =>
        u.unitId === editingUnit.unitId
          ? {
              ...u,
              serialNumber: updated.serialNumber ?? trimmedSerial,
              status: updated.status,
              conditionStatus: updated.conditionStatus,
              statusNote: updated.statusNote ?? null,
            }
          : u,
      );
      setEditingUnit(null);
      onUpdated?.({
        ...equipment,
        units: nextUnits,
      });
    } catch (err) {
      setUnitError(errorMessage(err, "Could not update unit. Please try again."));
    } finally {
      setSavingUnit(false);
    }
  }

  async function handleReactivateUnit(unit: ProviderEquipmentUnit) {
    if (!equipment) return;
    const targetEquipmentId = unit.equipmentId ?? equipment.equipmentId;
    setUnitError("");
    try {
      const updated = await updateMyProviderEquipmentUnit(
        targetEquipmentId,
        unit.unitId,
        {
          serialNumber: unit.serialNumber ?? equipment.serialNumber ?? "",
          status: "ACTIVE",
          conditionStatus: "GOOD",
          statusNote: unit.statusNote ?? null,
        },
      );
      const nextUnits = unitList.map((u) =>
        u.unitId === unit.unitId
          ? {
              ...u,
              status: updated.status,
              conditionStatus: updated.conditionStatus,
              statusNote: updated.statusNote ?? null,
            }
          : u,
      );
      onUpdated?.({
        ...equipment,
        units: nextUnits,
      });
    } catch (err) {
      setUnitError(errorMessage(err, "Could not reactivate unit."));
    }
  }

  function startDeactivateUnit(unit: ProviderEquipmentUnit) {
    setUnitError("");
    setDeactivatingUnit(unit);
    setDeactivateCondition("UNDER_MAINTENANCE");
    setDeactivateNote(unit.statusNote ?? "");
  }

  async function handleConfirmDeactivateUnit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!equipment || !deactivatingUnit) return;
    const targetEquipmentId =
      deactivatingUnit.equipmentId ?? equipment.equipmentId;
    setDeactivatingBusy(true);
    setUnitError("");
    try {
      const updated = await updateMyProviderEquipmentUnit(
        targetEquipmentId,
        deactivatingUnit.unitId,
        {
          serialNumber:
            deactivatingUnit.serialNumber ?? equipment.serialNumber ?? "",
          status: "INACTIVE",
          conditionStatus: deactivateCondition,
          statusNote: deactivateNote.trim() || null,
        },
      );
      const nextUnits = unitList.map((u) =>
        u.unitId === deactivatingUnit.unitId
          ? {
              ...u,
              status: updated.status,
              conditionStatus: updated.conditionStatus,
              statusNote: updated.statusNote ?? null,
            }
          : u,
      );
      setDeactivatingUnit(null);
      onUpdated?.({
        ...equipment,
        units: nextUnits,
      });
    } catch (err) {
      setUnitError(errorMessage(err, "Could not deactivate unit. Please try again."));
    } finally {
      setDeactivatingBusy(false);
    }
  }

  async function handleConfirmDeleteUnit() {
    if (!equipment || !deletingUnit) return;
    const targetEquipmentId = deletingUnit.equipmentId ?? equipment.equipmentId;
    const unitsInSameCatalog = unitList.filter(
      (u) => (u.equipmentId ?? equipment.equipmentId) === targetEquipmentId,
    );
    setDeletingBusy(true);
    setUnitError("");
    try {
      const assigned = assignmentByUnitId.get(deletingUnit.unitId);
      if (assigned) {
        await removeMyProviderEquipmentUnitFromSpace(
          targetEquipmentId,
          deletingUnit.unitId,
          assigned.spaceId,
        );
      }
      if (unitsInSameCatalog.length > 1) {
        await deleteMyProviderEquipmentUnit(
          targetEquipmentId,
          deletingUnit.unitId,
        );
      } else {
        await deleteMyProviderEquipmentWithImages(targetEquipmentId);
      }
      const remainingUnits = unitList.filter(
        (u) => u.unitId !== deletingUnit.unitId,
      );
      setDeletingUnit(null);
      if (remainingUnits.length === 0) {
        onUpdated?.({
          ...equipment,
          units: [],
        });
        onClose();
        return;
      }
      await reloadAssignments();
      onUpdated?.({
        ...equipment,
        units: remainingUnits,
      });
    } catch (err) {
      setUnitError(errorMessage(err, "Could not delete unit. Please try again."));
    } finally {
      setDeletingBusy(false);
    }
  }

  const specifications = parseSpecifications(equipment.specificationsJson);

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/35 p-3 sm:p-4"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="equipment-detail-title"
          className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl sm:max-h-[calc(100dvh-2rem)]"
          onMouseDown={(event) => event.stopPropagation()}
        >
          {/* Header */}
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#eeeeea] px-5 py-4 sm:px-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#64665f]">
                Equipment details ·{" "}
                <span className="font-mono normal-case" title={equipment.equipmentId}>
                  #{equipment.equipmentId.slice(0, 8)}
                </span>
              </p>
              <h2
                id="equipment-detail-title"
                className="mt-1 text-xl font-semibold text-[#20221f]"
              >
                {equipment.name}
              </h2>
              <p className="mt-1 text-sm text-[#64665f]">
                {equipment.category}
                {equipment.variant ? ` · ${equipment.variant}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close equipment details"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] transition-colors hover:bg-[#f0f0ec]"
            >
              <X size={18} />
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
            {/* 1. Equipment photos */}
            <section className="space-y-3 rounded-lg border border-[#e8e8e2] bg-[#fafaf8] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                    Equipment photos (
                    {galleryImages.length > 0
                      ? galleryImages.length
                      : equipment.imageUrl
                        ? 1
                        : 0}
                    )
                  </p>
                  <p className="mt-0.5 text-xs text-[#64665f]">
                    JPG, PNG, or WebP up to 10 MB per image.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(event) => void handleUploadImages(event.target.files)}
                  />
                  <button
                    type="button"
                    disabled={imageBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#d8d8d1] bg-white px-3 text-xs font-semibold text-[#343630] hover:bg-[#f0f0ec] disabled:opacity-50"
                  >
                    <ImagePlus size={14} />
                    {imageBusy ? "Uploading…" : "Add photos"}
                  </button>
                </div>
              </div>

              {imageError && (
                <p role="alert" className="text-xs text-[#a34d42]">
                  {imageError}
                </p>
              )}

              {galleryImages.length > 0 ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {galleryImages.map((img) => (
                    <div
                      key={img.imageId}
                      className="group relative aspect-4/3 overflow-hidden rounded-md border border-[#e0e0da] bg-[#f0f0ec]"
                    >
                      <ResolvedImage
                        src={img.imageUrl}
                        alt={equipment.name}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        disabled={imageBusy}
                        onClick={() => void handleDeleteImageById(img.imageId)}
                        aria-label="Remove photo"
                        title="Remove photo"
                        className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-md bg-white/90 text-[#a34d42] shadow-xs transition-colors hover:bg-[#fbefed] disabled:opacity-50"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : equipment.imageUrl ? (
                <div className="flex items-center gap-3">
                  <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-md border border-[#e0e0da] bg-[#f0f0ec]">
                    <ResolvedImage
                      src={equipment.imageUrl}
                      alt={equipment.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={imageBusy}
                    onClick={() => void handleDeleteLegacyImage()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#e6c3bd] bg-white px-3 text-xs font-semibold text-[#a34d42] hover:bg-[#fbefed] disabled:opacity-50"
                  >
                    <Trash2 size={14} />
                    Remove
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[#777973]">No photos uploaded yet.</p>
              )}
            </section>

            {/* 2. Overview — 1 field per row */}
            <section>
              <h3 className="mb-2 text-sm font-semibold text-[#343630]">
                Overview
              </h3>
              <dl className="divide-y divide-[#eeeeea] rounded-lg border border-[#eeeeea] bg-[#fcfcfa]">
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-40">
                    Equipment type
                  </dt>
                  <dd className="min-w-0 flex-1 text-sm font-medium text-[#20221f]">
                    {equipment.equipmentType}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-40">
                    Category
                  </dt>
                  <dd className="min-w-0 flex-1 text-sm font-medium text-[#20221f]">
                    {equipment.category}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-40">
                    Variant / Model
                  </dt>
                  <dd className="min-w-0 flex-1 text-sm font-medium text-[#20221f]">
                    {equipment.variant || "—"}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-40">
                    Rental price
                  </dt>
                  <dd className="min-w-0 flex-1 text-sm font-semibold text-[#20221f]">
                    {formatVndPrice(equipment.rentalPrice)}/h
                  </dd>
                </div>
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-40">
                    Quantity
                  </dt>
                  <dd className="min-w-0 flex-1 text-sm font-medium text-[#20221f]">
                    {unitList.length} {unitList.length === 1 ? "unit" : "units"}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-40 sm:pt-0.5">
                    Description
                  </dt>
                  <dd className="min-w-0 flex-1 whitespace-pre-line text-sm leading-6 text-[#686a64]">
                    {equipment.description || "—"}
                  </dd>
                </div>
              </dl>
            </section>

            {/* 3. Specifications */}
            <section className="rounded-lg border border-[#eeeeea] p-3.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                  Specifications
                </p>
                {specifications.kind === "entries" && (
                  <span className="text-xs text-[#6e7069]">
                    {specifications.items.length}{" "}
                    {specifications.items.length === 1 ? "spec" : "specs"}
                  </span>
                )}
              </div>
              {specifications.kind === "empty" ? (
                <p className="mt-1.5 text-[#64665f]">—</p>
              ) : specifications.kind === "text" ? (
                <p className="mt-1.5 whitespace-pre-line text-[#343630]">
                  {specifications.text}
                </p>
              ) : (
                <dl className="mt-2.5 divide-y divide-[#f0f0ec]">
                  {specifications.items.map((item) => (
                    <div
                      key={item.label}
                      className="grid grid-cols-1 gap-0.5 py-2 first:pt-0 last:pb-0 sm:grid-cols-[165px_1fr] sm:items-baseline sm:gap-4"
                    >
                      <dt className="text-xs font-medium text-[#64665f]">
                        {item.label}
                      </dt>
                      <dd className="wrap-break-word text-sm leading-5 text-[#20221f]">
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>

            {/* 4. Units table */}
            <section className="overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eeeeea] bg-[#fafaf8] px-4 py-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#20221f]">
                    Equipment units ({unitList.length})
                  </h3>
                  <p className="text-xs text-[#64665f]">
                    Manage serial numbers, status notes, deactivation, or deletion per unit.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={startAddUnit}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#39724b] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#2f603e]"
                >
                  <Plus size={14} />
                  Add serial
                </button>
              </div>

              {unitError && !addingUnit && !editingUnit && !deactivatingUnit && !deletingUnit && (
                <p
                  role="alert"
                  className="mx-4 mt-3 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-xs text-[#9c4339]"
                >
                  {unitError}
                </p>
              )}

              <div className="overflow-x-auto">
                <table className="w-full min-w-150 border-collapse text-left text-sm">
                  <thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.06em] text-[#777973]">
                    <tr>
                      <th className="px-4 py-2.5">Serial number</th>
                      <th className="px-3 py-2.5">Assigned space</th>
                      <th className="px-3 py-2.5">Condition</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eeeeea]">
                    {unitList.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-8 text-center text-xs text-[#777973]"
                        >
                          No serial units yet. Click &ldquo;Add serial&rdquo; to add one.
                        </td>
                      </tr>
                    ) : (
                      unitList.map((unit) => {
                        const assigned = assignmentByUnitId.get(unit.unitId);
                        return (
                        <tr key={unit.unitId} className="hover:bg-[#fcfcfa]">
                          <td className="px-4 py-3">
                            <p className="font-mono text-xs font-semibold text-[#20221f]">
                              {unit.serialNumber || `#${unit.unitId.slice(0, 8)}`}
                            </p>
                            {unit.statusNote && (
                              <p className="mt-0.5 text-xs text-[#686a64]">
                                {unit.statusNote}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-3 text-xs">
                            {assigned ? (
                              <div>
                                <p className="font-medium text-[#20221f]">
                                  {assigned.spaceName}
                                </p>
                                <p className="text-[11px] text-[#686a64]">
                                  {assigned.spaceType} ·{" "}
                                  {assigned.isIncludedInSpaceRate
                                    ? "Included in rate"
                                    : assigned.overrideRentalPrice != null
                                      ? `${formatVndPrice(assigned.overrideRentalPrice)}/booking`
                                      : "Base rental rate"}
                                </p>
                              </div>
                            ) : (
                              <span className="text-[#858680]">Unassigned</span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${getConditionTone(unit.conditionStatus)}`}
                            >
                              {unit.conditionStatus}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${getStatusTone(unit.status)}`}
                            >
                              {unit.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => startAssignUnit(unit)}
                                title={
                                  assigned
                                    ? "Change or remove space assignment"
                                    : "Assign unit to studio or darkroom"
                                }
                                aria-label={`Assign space for unit ${unit.serialNumber || unit.unitId}`}
                                className="flex h-8 w-8 items-center justify-center rounded-md text-[#39724b] hover:bg-[#e5f0e8]"
                              >
                                <Link2 size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditUnit(unit)}
                                title="Update serial number & status note"
                                aria-label={`Update unit ${unit.serialNumber || unit.unitId}`}
                                className="flex h-8 w-8 items-center justify-center rounded-md text-[#555750] hover:bg-[#f0f0ec]"
                              >
                                <Pencil size={14} />
                              </button>
                              {unit.status.toUpperCase() === "ACTIVE" ? (
                                <button
                                  type="button"
                                  onClick={() => startDeactivateUnit(unit)}
                                  title="Deactivate unit"
                                  aria-label={`Deactivate unit ${unit.serialNumber || unit.unitId}`}
                                  className="flex h-8 w-8 items-center justify-center rounded-md text-[#93651e] hover:bg-[#f8edd9]"
                                >
                                  <Ban size={14} />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleReactivateUnit(unit)}
                                  title="Reactivate unit (GOOD)"
                                  aria-label={`Reactivate unit ${unit.serialNumber || unit.unitId}`}
                                  className="flex h-8 w-8 items-center justify-center rounded-md text-[#39724b] hover:bg-[#e5f0e8]"
                                >
                                  <RotateCcw size={14} />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setUnitError("");
                                  setDeletingUnit(unit);
                                }}
                                title="Delete unit"
                                aria-label={`Delete unit ${unit.serialNumber || unit.unitId}`}
                                className="flex h-8 w-8 items-center justify-center rounded-md text-[#a34d42] hover:bg-[#fbefed]"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <ModalActions className="px-5 py-4 sm:px-6">
            {onManageAvailability && (
              <Button
                type="button"
                variant="outlinePrimary"
                onClick={() => onManageAvailability(equipment)}
              >
                Availability
              </Button>
            )}
            <Button
              type="button"
              variant="outlinePrimary"
              onClick={() => onEdit(equipment)}
            >
              Edit
            </Button>
            <Button type="button" variant="dark" onClick={onClose}>
              Close
            </Button>
          </ModalActions>
        </section>
      </div>

      {/* Sub-modal: Add new serial unit */}
      {addingUnit && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-[#171815]/45 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !creatingUnit) {
              setAddingUnit(false);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-unit-title"
            className="w-full max-w-md overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#eeeeea] px-5 py-4">
              <div>
                <h3
                  id="add-unit-title"
                  className="text-base font-semibold text-[#20221f]"
                >
                  Add serial unit
                </h3>
                <p className="mt-0.5 text-xs text-[#64665f]">
                  Add a new serialized unit to &ldquo;{equipment.name}&rdquo;.
                </p>
              </div>
              <button
                type="button"
                disabled={creatingUnit}
                onClick={() => setAddingUnit(false)}
                aria-label="Close"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={(event) => void handleCreateUnit(event)}>
              <div className="space-y-3.5 px-5 py-4">
                {unitError && (
                  <p
                    role="alert"
                    className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-xs text-[#9c4339]"
                  >
                    {unitError}
                  </p>
                )}
                <div className="grid gap-1.5">
                  <label
                    htmlFor="unit-add-serial"
                    className="text-sm font-medium text-[#343630]"
                  >
                    Serial number <span className="text-[#a34d42]">*</span>
                  </label>
                  <input
                    id="unit-add-serial"
                    type="text"
                    required
                    maxLength={100}
                    value={newSerial}
                    onChange={(event) => setNewSerial(event.target.value)}
                    placeholder="e.g. SN-HB500-002"
                    className={`${inputClassName} font-mono uppercase`}
                  />
                </div>
              </div>
              <ModalActions className="px-5 py-3.5">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={creatingUnit}
                  onClick={() => setAddingUnit(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={creatingUnit}>
                  {creatingUnit ? "Adding…" : "Add serial"}
                </Button>
              </ModalActions>
            </form>
          </section>
        </div>
      )}

      {/* Sub-modal: Update unit (serial number & status note ONLY) */}
      {editingUnit && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-[#171815]/45 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !savingUnit) {
              setEditingUnit(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-unit-title"
            className="w-full max-w-md overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#eeeeea] px-5 py-4">
              <div>
                <h3
                  id="edit-unit-title"
                  className="text-base font-semibold text-[#20221f]"
                >
                  Update unit
                </h3>
                <p className="mt-0.5 text-xs text-[#64665f]">
                  Edit the serial number and status note for this unit.
                </p>
              </div>
              <button
                type="button"
                disabled={savingUnit}
                onClick={() => setEditingUnit(null)}
                aria-label="Close"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={(event) => void handleSaveUnitEdit(event)}>
              <div className="space-y-3.5 px-5 py-4">
                {unitError && (
                  <p
                    role="alert"
                    className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-xs text-[#9c4339]"
                  >
                    {unitError}
                  </p>
                )}
                <div className="grid gap-1.5">
                  <label
                    htmlFor="unit-edit-serial"
                    className="text-sm font-medium text-[#343630]"
                  >
                    Serial number <span className="text-[#a34d42]">*</span>
                  </label>
                  <input
                    id="unit-edit-serial"
                    type="text"
                    required
                    maxLength={100}
                    value={editSerial}
                    onChange={(event) => setEditSerial(event.target.value)}
                    placeholder="e.g. SN-HB500-001"
                    className={`${inputClassName} font-mono uppercase`}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <label
                      htmlFor="unit-edit-condition"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Condition
                    </label>
                    <select
                      id="unit-edit-condition"
                      value={editCondition}
                      onChange={(event) => {
                        const next =
                          event.target.value as ProviderEquipmentConditionStatus;
                        setEditCondition(next);
                        if (next !== "GOOD") setEditStatus("INACTIVE");
                      }}
                      className={inputClassName}
                    >
                      <option value="GOOD">GOOD</option>
                      <option value="UNDER_MAINTENANCE">UNDER_MAINTENANCE</option>
                      <option value="NEEDS_REPAIR">NEEDS_REPAIR</option>
                      <option value="DAMAGED">DAMAGED</option>
                    </select>
                  </div>
                  <div className="grid gap-1.5">
                    <label
                      htmlFor="unit-edit-status"
                      className="text-sm font-medium text-[#343630]"
                    >
                      Status
                    </label>
                    <select
                      id="unit-edit-status"
                      disabled={editCondition !== "GOOD"}
                      value={editCondition !== "GOOD" ? "INACTIVE" : editStatus}
                      onChange={(event) =>
                        setEditStatus(event.target.value as ProviderEquipmentStatus)
                      }
                      className={`${inputClassName} disabled:bg-[#f5f5f1]`}
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="INACTIVE">INACTIVE</option>
                    </select>
                  </div>
                </div>
                <div className="grid gap-1.5">
                  <label
                    htmlFor="unit-edit-note"
                    className="text-sm font-medium text-[#343630]"
                  >
                    Status note{" "}
                    <span className="font-normal text-[#64665f]">(optional)</span>
                  </label>
                  <textarea
                    id="unit-edit-note"
                    rows={3}
                    maxLength={1000}
                    value={editStatusNote}
                    onChange={(event) => setEditStatusNote(event.target.value)}
                    placeholder="e.g. Minor scratch on body, lens clean"
                    className="min-h-20 w-full resize-y rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15"
                  />
                </div>
              </div>
              <ModalActions className="px-5 py-3.5">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={savingUnit}
                  onClick={() => setEditingUnit(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={savingUnit}>
                  {savingUnit ? "Saving…" : "Save unit"}
                </Button>
              </ModalActions>
            </form>
          </section>
        </div>
      )}

      {/* Sub-modal: Deactivate unit */}
      {deactivatingUnit && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-[#171815]/45 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deactivatingBusy) {
              setDeactivatingUnit(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="deactivate-unit-title"
            className="w-full max-w-md overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#eeeeea] px-5 py-4">
              <div>
                <h3
                  id="deactivate-unit-title"
                  className="text-base font-semibold text-[#20221f]"
                >
                  Deactivate unit
                </h3>
                <p className="mt-0.5 font-mono text-xs text-[#64665f]">
                  {deactivatingUnit.serialNumber ||
                    `#${deactivatingUnit.unitId.slice(0, 8)}`}
                </p>
              </div>
              <button
                type="button"
                disabled={deactivatingBusy}
                onClick={() => setDeactivatingUnit(null)}
                aria-label="Close"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={(event) => void handleConfirmDeactivateUnit(event)}>
              <div className="space-y-3.5 px-5 py-4">
                {unitError && (
                  <p
                    role="alert"
                    className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-xs text-[#9c4339]"
                  >
                    {unitError}
                  </p>
                )}
                <div className="grid gap-1.5">
                  <label
                    htmlFor="unit-deactivate-condition"
                    className="text-sm font-medium text-[#343630]"
                  >
                    Condition status
                  </label>
                  <select
                    id="unit-deactivate-condition"
                    value={deactivateCondition}
                    onChange={(event) =>
                      setDeactivateCondition(
                        event.target.value as UnitDeactivateCondition,
                      )
                    }
                    className={inputClassName}
                  >
                    {DEACTIVATE_CONDITIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-1.5">
                  <label
                    htmlFor="unit-deactivate-note"
                    className="text-sm font-medium text-[#343630]"
                  >
                    Status note{" "}
                    <span className="font-normal text-[#64665f]">(optional)</span>
                  </label>
                  <textarea
                    id="unit-deactivate-note"
                    rows={3}
                    maxLength={1000}
                    value={deactivateNote}
                    onChange={(event) => setDeactivateNote(event.target.value)}
                    placeholder="Reason for setting this unit inactive..."
                    className="min-h-20 w-full resize-y rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15"
                  />
                </div>
              </div>
              <ModalActions className="px-5 py-3.5">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={deactivatingBusy}
                  onClick={() => setDeactivatingUnit(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={deactivatingBusy}
                >
                  {deactivatingBusy ? "Updating…" : "Set inactive"}
                </Button>
              </ModalActions>
            </form>
          </section>
        </div>
      )}

      {/* Sub-modal: Assign unit to space */}
      {assigningUnit && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-[#171815]/45 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !assignBusy) {
              setAssigningUnit(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="assign-unit-title"
            className="w-full max-w-md overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#eeeeea] px-5 py-4">
              <div>
                <h3
                  id="assign-unit-title"
                  className="text-base font-semibold text-[#20221f]"
                >
                  Space assignment
                </h3>
                <p className="mt-0.5 font-mono text-xs text-[#64665f]">
                  {assigningUnit.serialNumber ||
                    `#${assigningUnit.unitId.slice(0, 8)}`}
                </p>
              </div>
              <button
                type="button"
                disabled={assignBusy}
                onClick={() => setAssigningUnit(null)}
                aria-label="Close"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={(event) => void handleSaveUnitAssignment(event)}>
              <div className="space-y-3.5 px-5 py-4">
                {assignError && (
                  <p
                    role="alert"
                    className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-xs text-[#9c4339]"
                  >
                    {assignError}
                  </p>
                )}
                {spaces.length === 0 ? (
                  <p className="text-xs text-[#777973]">
                    No studio or darkroom spaces found yet. Create a space first to assign this unit.
                  </p>
                ) : (
                  <>
                    <div className="grid gap-1.5">
                      <label
                        htmlFor="unit-assign-space"
                        className="text-sm font-medium text-[#343630]"
                      >
                        Studio or darkroom <span className="text-[#a34d42]">*</span>
                      </label>
                      <select
                        id="unit-assign-space"
                        value={assignSpaceId}
                        onChange={(event) => setAssignSpaceId(event.target.value)}
                        className={inputClassName}
                      >
                        {spaces.map((space) => (
                          <option key={space.spaceId} value={space.spaceId}>
                            {space.name} ({space.type})
                          </option>
                        ))}
                      </select>
                    </div>

                    <label className="flex items-center gap-2 text-sm font-medium text-[#343630]">
                      <input
                        type="checkbox"
                        checked={assignIncludedInRate}
                        onChange={(event) =>
                          setAssignIncludedInRate(event.target.checked)
                        }
                        className="h-4 w-4 rounded border-[#d8d8d1] accent-[#39724b]"
                      />
                      Included in space hourly rate
                    </label>

                    {!assignIncludedInRate && (
                      <div className="grid gap-1.5">
                        <label
                          htmlFor="unit-assign-override-price"
                          className="text-sm font-medium text-[#343630]"
                        >
                          Override rental price (VND){" "}
                          <span className="font-normal text-[#64665f]">
                            (optional)
                          </span>
                        </label>
                        <input
                          id="unit-assign-override-price"
                          type="number"
                          min={0}
                          step="1000"
                          value={assignOverridePrice}
                          onChange={(event) =>
                            setAssignOverridePrice(event.target.value)
                          }
                          placeholder={
                            equipment.rentalPrice != null
                              ? `Leave blank to use base (${equipment.rentalPrice.toLocaleString("vi-VN")} VND)`
                              : "Leave blank to use base price"
                          }
                          className={inputClassName}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
              <ModalActions className="px-5 py-3.5">
                {assignmentByUnitId.has(assigningUnit.unitId) && (
                  <Button
                    type="button"
                    variant="dangerOutline"
                    className="sm:mr-auto"
                    disabled={assignBusy}
                    onClick={() => void handleUnassignUnit()}
                  >
                    Unassign
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  disabled={assignBusy}
                  onClick={() => setAssigningUnit(null)}
                >
                  Cancel
                </Button>
                {spaces.length > 0 && (
                  <Button type="submit" variant="primary" disabled={assignBusy || !assignSpaceId}>
                    {assignBusy ? "Saving…" : "Save assignment"}
                  </Button>
                )}
              </ModalActions>
            </form>
          </section>
        </div>
      )}

      {/* Sub-modal: Delete unit */}
      {deletingUnit && (
        <ConfirmDeleteDialog
          title="Delete this unit?"
          description={`Unit "${deletingUnit.serialNumber || deletingUnit.unitId.slice(0, 8)}" will be permanently deleted. If it has booking history, deactivate it instead.`}
          confirming={deletingBusy}
          error={unitError || undefined}
          onCancel={() => {
            if (!deletingBusy) {
              setDeletingUnit(null);
              setUnitError("");
            }
          }}
          onConfirm={() => void handleConfirmDeleteUnit()}
        />
      )}
    </>
  );
}
