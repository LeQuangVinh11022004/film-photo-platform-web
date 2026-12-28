"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import axios from "axios";
import {
  AlertTriangle,
  FlaskConical,
  ImagePlus,
  Link2,
  MinusCircle,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type {
  ProviderChemical,
  ProviderChemicalAssignment,
  ProviderChemicalBatch,
  ProviderChemicalBatchMovementType,
  ProviderChemicalBatchStatus,
} from "@/features/provider-chemical";
import {
  applyMyProviderChemicalBatchMovement,
  assignMyProviderChemicalToDarkroom,
  createMyProviderChemicalBatch,
  deleteMyProviderChemicalImage,
  getMyProviderChemical,
  getMyProviderChemicalBatch,
  listMyProviderChemicalAssignments,
  listMyProviderChemicalBatches,
  removeMyProviderChemicalFromDarkroom,
  updateMyProviderChemicalBatch,
  uploadMyProviderChemicalImage,
} from "@/features/provider-chemical/api";
import { listMyProviderSpaces } from "@/features/provider-space/api";
import type { ProviderSpace } from "@/features/provider-space";
import {
  formatVndPrice,
  getChemicalStatusTone,
} from "@/features/provider-chemical/utils";
import { formatDisplayDate } from "@/shared/utils/scheduleTimezone";
import { ResolvedImage } from "@/shared/components/ResolvedImage";
import { Button, ModalActions } from "@/shared/components/Button";

type Props = {
  chemical: ProviderChemical | null;
  onClose: () => void;
  onEdit?: (chemical: ProviderChemical) => void;
  onAdjustStock: (chemical: ProviderChemical) => void;
  onUpdated?: (chemical: ProviderChemical) => void;
};

const inputClass =
  "h-9 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-xs text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

function errorMessage(error: unknown, fallback = "Action failed. Please try again.") {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string; detail?: string } | undefined;
    return data?.message ?? data?.detail ?? fallback;
  }
  if (error instanceof Error) return error.message;
  return fallback;
}

export function ChemicalDetailsModal({
  chemical,
  onClose,
  onEdit,
  onAdjustStock,
  onUpdated,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState("");

  // Darkroom assignments state
  const [assignments, setAssignments] = useState<ProviderChemicalAssignment[]>([]);
  const [darkrooms, setDarkrooms] = useState<ProviderSpace[]>([]);
  const [assignmentBusy, setAssignmentBusy] = useState(false);
  const [assignmentError, setAssignmentError] = useState("");
  const [selectedDarkroomId, setSelectedDarkroomId] = useState("");
  const [includedInRate, setIncludedInRate] = useState(false);

  // Chemical batches / lots state
  const [batches, setBatches] = useState<ProviderChemicalBatch[]>([]);
  const [batchError, setBatchError] = useState("");

  // Add batch sub-modal
  const [addingBatch, setAddingBatch] = useState(false);
  const [newBatchNumber, setNewBatchNumber] = useState("");
  const [newBatchQty, setNewBatchQty] = useState("1");
  const [newBatchCost, setNewBatchCost] = useState("0");
  const [newBatchExpiresOn, setNewBatchExpiresOn] = useState("");
  const [newBatchShelfLifeDays, setNewBatchShelfLifeDays] = useState("");
  const [newBatchSupplier, setNewBatchSupplier] = useState("");
  const [newBatchNote, setNewBatchNote] = useState("");
  const [batchSaving, setBatchSaving] = useState(false);

  // Edit batch sub-modal
  const [editingBatch, setEditingBatch] = useState<ProviderChemicalBatch | null>(null);
  const [editExpiresOn, setEditExpiresOn] = useState("");
  const [editOpenedDate, setEditOpenedDate] = useState("");
  const [editShelfLifeDays, setEditShelfLifeDays] = useState("");
  const [editBatchStatus, setEditBatchStatus] =
    useState<ProviderChemicalBatchStatus>("ACTIVE");
  const [editBatchNote, setEditBatchNote] = useState("");

  // Consume / waste batch sub-modal
  const [movingBatch, setMovingBatch] = useState<ProviderChemicalBatch | null>(null);
  const [moveType, setMoveType] =
    useState<ProviderChemicalBatchMovementType>("CONSUMPTION");
  const [moveQty, setMoveQty] = useState("0.25");
  const [moveNote, setMoveNote] = useState("");

  const [loadedChemicalId, setLoadedChemicalId] = useState<string | null>(null);
  const chemicalId = chemical?.chemicalId;
  const assignmentsLoading = Boolean(chemicalId && loadedChemicalId !== chemicalId);
  const batchesLoading = Boolean(chemicalId && loadedChemicalId !== chemicalId);

  useEffect(() => {
    if (!chemicalId) return;
    let cancelled = false;
    Promise.all([
      listMyProviderChemicalAssignments(chemicalId),
      listMyProviderSpaces({ type: "DARKROOM", page: 1, pageSize: 100 }),
      listMyProviderChemicalBatches(chemicalId),
    ])
      .then(([assignedRows, spaceResult, batchRows]) => {
        if (cancelled) return;
        setAssignments(assignedRows);
        const darkroomList = spaceResult.items.filter(
          (item) => item.type.toUpperCase() === "DARKROOM",
        );
        setDarkrooms(darkroomList);
        const assignedSet = new Set(assignedRows.map((row) => row.darkroomId));
        const firstUnassigned = darkroomList.find(
          (item) => !assignedSet.has(item.spaceId),
        );
        setSelectedDarkroomId(firstUnassigned?.spaceId ?? "");
        setBatches(batchRows);
        setAssignmentError("");
        setBatchError("");
        setLoadedChemicalId(chemicalId);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setAssignmentError(errorMessage(err));
          setLoadedChemicalId(chemicalId);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [chemicalId]);

  if (!chemical) return null;

  const assignedIds = new Set(assignments.map((row) => row.darkroomId));
  const unassignedDarkrooms = darkrooms.filter(
    (space) => !assignedIds.has(space.spaceId),
  );

  async function refreshBatchesAndParent(targetChemicalId: string) {
    const [nextBatches, refreshedChemical] = await Promise.all([
      listMyProviderChemicalBatches(targetChemicalId),
      getMyProviderChemical(targetChemicalId),
    ]);
    setBatches(nextBatches);
    onUpdated?.(refreshedChemical);
  }

  function openAddBatch() {
    if (!chemical) return;
    setBatchError("");
    setNewBatchNumber("");
    setNewBatchQty("1");
    setNewBatchCost(chemical.unitCost != null ? String(chemical.unitCost) : "0");
    setNewBatchExpiresOn(
      new Date(Date.now() + 180 * 86_400_000).toISOString().slice(0, 10),
    );
    setNewBatchShelfLifeDays("");
    setNewBatchSupplier("");
    setNewBatchNote("");
    setAddingBatch(true);
  }

  async function handleCreateBatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chemical) return;
    const qty = Number(newBatchQty);
    const cost = Number(newBatchCost);
    const todayUtc = new Date().toISOString().slice(0, 10);
    if (!Number.isFinite(qty) || qty <= 0) {
      setBatchError("Lot quantity must be greater than zero.");
      return;
    }
    if (!Number.isFinite(cost) || cost < 0) {
      setBatchError("Unit cost must be zero or greater.");
      return;
    }
    if (!newBatchExpiresOn || newBatchExpiresOn < todayUtc) {
      setBatchError("A future or today expiry date is required.");
      return;
    }
    const shelfDays =
      newBatchShelfLifeDays.trim() === ""
        ? null
        : Number.parseInt(newBatchShelfLifeDays, 10);
    if (shelfDays !== null && (!Number.isInteger(shelfDays) || shelfDays < 1 || shelfDays > 3650)) {
      setBatchError("Opened shelf life must be between 1 and 3650 days.");
      return;
    }

    setBatchSaving(true);
    setBatchError("");
    try {
      await createMyProviderChemicalBatch(chemical.chemicalId, {
        batchNumber: newBatchNumber.trim() || null,
        quantity: qty,
        unitCost: cost,
        expiresOn: newBatchExpiresOn,
        openedAt: null,
        openedShelfLifeDays: shelfDays,
        supplierOrReference: newBatchSupplier.trim() || null,
        note: newBatchNote.trim() || null,
      });
      await refreshBatchesAndParent(chemical.chemicalId);
      setAddingBatch(false);
    } catch (err) {
      setBatchError(errorMessage(err, "Could not add chemical lot."));
    } finally {
      setBatchSaving(false);
    }
  }

  function openEditBatch(batch: ProviderChemicalBatch) {
    if (!chemical) return;
    setBatchError("");
    setEditingBatch(batch);
    setEditExpiresOn(batch.expiresOn);
    setEditOpenedDate(batch.openedAt ? batch.openedAt.slice(0, 10) : "");
    setEditShelfLifeDays(
      batch.openedShelfLifeDays != null ? String(batch.openedShelfLifeDays) : "",
    );
    const st = batch.status.toUpperCase();
    setEditBatchStatus(
      st === "INACTIVE" || st === "EXPIRED" ? st : "ACTIVE",
    );
    setEditBatchNote(batch.statusNote ?? "");
    void getMyProviderChemicalBatch(chemical.chemicalId, batch.batchId)
      .then((latest) => {
        setEditExpiresOn(latest.expiresOn);
        setEditOpenedDate(latest.openedAt ? latest.openedAt.slice(0, 10) : "");
        setEditShelfLifeDays(
          latest.openedShelfLifeDays != null
            ? String(latest.openedShelfLifeDays)
            : "",
        );
        const latestSt = latest.status.toUpperCase();
        setEditBatchStatus(
          latestSt === "INACTIVE" || latestSt === "EXPIRED" ? latestSt : "ACTIVE",
        );
        setEditBatchNote(latest.statusNote ?? "");
      })
      .catch(() => undefined);
  }

  async function handleUpdateBatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chemical || !editingBatch) return;
    if (!editExpiresOn) {
      setBatchError("Expiry date is required.");
      return;
    }
    const todayUtc = new Date().toISOString().slice(0, 10);
    if (editOpenedDate && editOpenedDate > todayUtc) {
      setBatchError("Opened date cannot be in the future.");
      return;
    }
    const shelfDays =
      editShelfLifeDays.trim() === ""
        ? null
        : Number.parseInt(editShelfLifeDays, 10);
    if (shelfDays !== null && (!Number.isInteger(shelfDays) || shelfDays < 1 || shelfDays > 3650)) {
      setBatchError("Opened shelf life must be between 1 and 3650 days.");
      return;
    }

    setBatchSaving(true);
    setBatchError("");
    try {
      await updateMyProviderChemicalBatch(
        chemical.chemicalId,
        editingBatch.batchId,
        {
          expiresOn: editExpiresOn,
          openedAt: editOpenedDate ? `${editOpenedDate}T00:00:00Z` : null,
          openedShelfLifeDays: shelfDays,
          status: editBatchStatus,
          statusNote: editBatchNote.trim() || null,
        },
      );
      await refreshBatchesAndParent(chemical.chemicalId);
      setEditingBatch(null);
    } catch (err) {
      setBatchError(errorMessage(err, "Could not update chemical lot."));
    } finally {
      setBatchSaving(false);
    }
  }

  function openBatchMovement(batch: ProviderChemicalBatch) {
    setBatchError("");
    setMovingBatch(batch);
    setMoveType("CONSUMPTION");
    setMoveQty(String(Math.min(1, batch.remainingQuantity)));
    setMoveNote("");
  }

  async function handleBatchMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chemical || !movingBatch) return;
    const qty = Number(moveQty);
    if (!Number.isFinite(qty) || qty <= 0 || qty > movingBatch.remainingQuantity) {
      setBatchError(
        `Quantity must be between 0.001 and ${movingBatch.remainingQuantity} ${chemical.stockUnit}.`,
      );
      return;
    }

    setBatchSaving(true);
    setBatchError("");
    try {
      await applyMyProviderChemicalBatchMovement(
        chemical.chemicalId,
        movingBatch.batchId,
        {
          movementType: moveType,
          quantity: qty,
          note: moveNote.trim() || null,
        },
      );
      await refreshBatchesAndParent(chemical.chemicalId);
      setMovingBatch(null);
    } catch (err) {
      setBatchError(errorMessage(err, "Could not record lot movement."));
    } finally {
      setBatchSaving(false);
    }
  }

  async function refreshAssignments(
    targetChemicalId: string,
    currentDarkrooms: ProviderSpace[],
  ) {
    const nextRows = await listMyProviderChemicalAssignments(targetChemicalId);
    setAssignments(nextRows);
    const nextSet = new Set(nextRows.map((row) => row.darkroomId));
    const nextAvailable = currentDarkrooms.find((d) => !nextSet.has(d.spaceId));
    setSelectedDarkroomId(nextAvailable?.spaceId ?? "");
  }

  async function handleAssignDarkroom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chemical || !selectedDarkroomId || assignmentBusy) return;
    setAssignmentBusy(true);
    setAssignmentError("");
    try {
      await assignMyProviderChemicalToDarkroom(
        chemical.chemicalId,
        selectedDarkroomId,
        { isIncludedInSpaceRate: includedInRate },
      );
      setIncludedInRate(false);
      await refreshAssignments(chemical.chemicalId, darkrooms);
    } catch (err) {
      setAssignmentError(errorMessage(err));
    } finally {
      setAssignmentBusy(false);
    }
  }

  async function handleToggleIncludedRate(row: ProviderChemicalAssignment) {
    if (!chemical || assignmentBusy) return;
    setAssignmentBusy(true);
    setAssignmentError("");
    try {
      await assignMyProviderChemicalToDarkroom(
        chemical.chemicalId,
        row.darkroomId,
        { isIncludedInSpaceRate: !row.isIncludedInSpaceRate },
      );
      await refreshAssignments(chemical.chemicalId, darkrooms);
    } catch (err) {
      setAssignmentError(errorMessage(err));
    } finally {
      setAssignmentBusy(false);
    }
  }

  async function handleRemoveDarkroom(darkroomId: string) {
    if (!chemical || assignmentBusy) return;
    setAssignmentBusy(true);
    setAssignmentError("");
    try {
      await removeMyProviderChemicalFromDarkroom(chemical.chemicalId, darkroomId);
      await refreshAssignments(chemical.chemicalId, darkrooms);
    } catch (err) {
      setAssignmentError(errorMessage(err));
    } finally {
      setAssignmentBusy(false);
    }
  }

  async function handleUploadImage(file: File | undefined) {
    if (!file || !chemical) return;
    setImageBusy(true);
    setImageError("");
    try {
      const updated = await uploadMyProviderChemicalImage(
        chemical.chemicalId,
        file,
      );
      onUpdated?.(updated);
    } catch (err) {
      setImageError(errorMessage(err));
    } finally {
      setImageBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleDeleteImage() {
    if (!chemical) return;
    setImageBusy(true);
    setImageError("");
    try {
      await deleteMyProviderChemicalImage(chemical.chemicalId);
      onUpdated?.({ ...chemical, imageUrl: null });
    } catch (err) {
      setImageError(errorMessage(err));
    } finally {
      setImageBusy(false);
    }
  }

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
          aria-labelledby="chemical-detail-title"
          className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl sm:max-h-[calc(100dvh-2rem)]"
          onMouseDown={(event) => event.stopPropagation()}
        >
          {/* Header */}
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#eeeeea] px-5 py-4 sm:px-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#64665f]">
                Chemical details ·{" "}
                <span
                  className="font-mono normal-case"
                  title={chemical.chemicalId}
                >
                  #{chemical.chemicalId.slice(0, 8)}
                </span>
              </p>
              <h2
                id="chemical-detail-title"
                className="mt-1 text-xl font-semibold text-[#20221f]"
              >
                {chemical.name}
              </h2>
              <p className="mt-1 text-sm text-[#64665f]">
                {chemical.chemicalType}
                {chemical.brand ? ` · ${chemical.brand}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close chemical details"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] transition-colors hover:bg-[#f0f0ec]"
            >
              <X size={18} />
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
            {/* 1. Chemical image */}
            <section className="flex flex-wrap items-center gap-3 rounded-lg border border-[#e8e8e2] bg-[#fafaf8] p-3.5">
              {chemical.imageUrl ? (
                <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-md border border-[#e0e0da] bg-[#f0f0ec]">
                  <ResolvedImage
                    src={chemical.imageUrl}
                    alt={chemical.name}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : null}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                  Chemical photo
                </p>
                <p className="mt-0.5 text-xs text-[#64665f]">
                  {chemical.imageUrl
                    ? "JPG, PNG, or WebP up to 10 MB."
                    : "No image uploaded yet (JPG, PNG, WebP up to 10 MB)."}
                </p>
                {imageError && (
                  <p role="alert" className="mt-1 text-xs text-[#a34d42]">
                    {imageError}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) =>
                    void handleUploadImage(event.target.files?.[0])
                  }
                />
                <button
                  type="button"
                  disabled={imageBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#d8d8d1] bg-white px-3 text-xs font-semibold text-[#343630] hover:bg-[#f0f0ec] disabled:opacity-50"
                >
                  <ImagePlus size={14} />
                  {imageBusy
                    ? "Uploading…"
                    : chemical.imageUrl
                      ? "Replace image"
                      : "Upload image"}
                </button>
                {chemical.imageUrl && (
                  <button
                    type="button"
                    disabled={imageBusy}
                    onClick={() => void handleDeleteImage()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#e6c3bd] bg-white px-3 text-xs font-semibold text-[#a34d42] hover:bg-[#fbefed] disabled:opacity-50"
                  >
                    <Trash2 size={14} />
                    Remove
                  </button>
                )}
              </div>
            </section>

            {/* 2. Overview */}
            <section>
              <h3 className="mb-2 text-sm font-semibold text-[#343630]">
                Overview
              </h3>
              <dl className="divide-y divide-[#eeeeea] rounded-lg border border-[#eeeeea] bg-[#fcfcfa]">
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                    Usable / Total stock
                  </dt>
                  <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm font-semibold text-[#20221f]">
                    <span>
                      {chemical.usableStockQuantity ?? chemical.stockQuantity} /{" "}
                      {chemical.stockQuantity} {chemical.stockUnit}
                    </span>
                    {chemical.isLowStock && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#f5e4e1] px-2 py-0.5 text-[11px] font-semibold text-[#a34d42]">
                        <AlertTriangle size={12} /> Low usable stock
                      </span>
                    )}
                  </dd>
                </div>

                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                    Minimum stock
                  </dt>
                  <dd className="min-w-0 flex-1 text-sm font-medium text-[#20221f]">
                    {chemical.minimumStock} {chemical.stockUnit}
                  </dd>
                </div>

                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                    Unit cost / Selling price
                  </dt>
                  <dd className="min-w-0 flex-1 text-sm font-medium text-[#20221f]">
                    {formatVndPrice(chemical.unitCost)} ·{" "}
                    <strong className="text-[#20221f]">
                      {formatVndPrice(chemical.unitSellingPrice)}
                    </strong>
                  </dd>
                </div>

                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                    Next expiry
                  </dt>
                  <dd className="min-w-0 flex-1 text-sm font-medium text-[#20221f]">
                    {chemical.expiresOn
                      ? formatDisplayDate(chemical.expiresOn)
                      : "—"}
                  </dd>
                </div>

                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44">
                    Status
                  </dt>
                  <dd className="min-w-0 flex-1">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${getChemicalStatusTone(chemical.status)}`}
                    >
                      {chemical.status}
                    </span>
                  </dd>
                </div>

                {chemical.statusNote && (
                  <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                    <dt className="shrink-0 text-xs font-medium text-[#64665f] sm:w-44 sm:pt-0.5">
                      Status note
                    </dt>
                    <dd className="min-w-0 flex-1 whitespace-pre-wrap text-sm text-[#343630]">
                      {chemical.statusNote}
                    </dd>
                  </div>
                )}
              </dl>
            </section>

            {/* 3. Chemical Lots / Batches */}
            <section className="overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eeeeea] bg-[#fafaf8] px-4 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <FlaskConical size={15} className="text-[#39724b]" />
                    <h3 className="text-sm font-semibold text-[#20221f]">
                      Chemical lots &amp; batches ({batches.length})
                    </h3>
                  </div>
                  <p className="mt-0.5 text-xs text-[#64665f]">
                    Track batch expiry, opened shelf-life oxidation windows, and per-lot consumption or waste.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddBatch}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#39724b] px-3 text-xs font-semibold text-white hover:bg-[#2f603e]"
                >
                  <Plus size={14} />
                  Add lot
                </button>
              </div>

              {batchError && !addingBatch && !editingBatch && !movingBatch && (
                <p
                  role="alert"
                  className="mx-4 mt-3 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-xs text-[#9c4339]"
                >
                  {batchError}
                </p>
              )}

              <div className="overflow-x-auto">
                <table className="w-full min-w-165 border-collapse text-left text-xs">
                  <thead className="bg-[#f8f8f5] font-semibold uppercase tracking-[0.06em] text-[#777973]">
                    <tr>
                      <th className="px-4 py-2.5">Lot / Batch</th>
                      <th className="px-3 py-2.5">Remaining</th>
                      <th className="px-3 py-2.5">Effective Expiry</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eeeeea]">
                    {batchesLoading ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-[#777973]">
                          Loading chemical lots…
                        </td>
                      </tr>
                    ) : batches.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-[#777973]">
                          No chemical lots recorded yet. Click &ldquo;Add lot&rdquo; to receive stock.
                        </td>
                      </tr>
                    ) : (
                      batches.map((b) => (
                        <tr key={b.batchId} className="hover:bg-[#fcfcfa]">
                          <td className="px-4 py-2.5">
                            <p className="font-mono font-semibold text-[#20221f]">
                              {b.batchNumber}
                            </p>
                            <p className="text-[11px] text-[#686a64]">
                              Cost: {formatVndPrice(b.unitCost)}
                              {b.openedAt
                                ? ` · Opened ${formatDisplayDate(b.openedAt.slice(0, 10))}`
                                : ""}
                            </p>
                            {b.statusNote && (
                              <p className="text-[11px] text-[#858680]">
                                {b.statusNote}
                              </p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-[#20221f]">
                            {b.remainingQuantity} / {b.initialQuantity}{" "}
                            {chemical.stockUnit}
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-medium text-[#343630]">
                              {formatDisplayDate(b.effectiveExpiresOn)}
                            </p>
                            {b.effectiveExpiresOn !== b.expiresOn && (
                              <p className="text-[11px] text-[#858680]">
                                Sealed exp: {formatDisplayDate(b.expiresOn)}
                              </p>
                            )}
                            {b.isExpired && (
                              <span className="mt-0.5 inline-block rounded bg-[#f5e4e1] px-1.5 py-0.5 text-[10px] font-semibold text-[#a34d42]">
                                EXPIRED
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                b.status.toUpperCase() === "ACTIVE" && !b.isExpired
                                  ? "bg-[#e5f0e8] text-[#39724b]"
                                  : "bg-[#f5e4e1] text-[#a34d42]"
                              }`}
                            >
                              {b.status}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <div className="flex justify-end gap-1">
                              {b.remainingQuantity > 0 &&
                                b.status.toUpperCase() === "ACTIVE" &&
                                !b.isExpired && (
                                  <button
                                    type="button"
                                    onClick={() => openBatchMovement(b)}
                                    title="Record consumption or waste on this lot"
                                    className="inline-flex h-7 items-center gap-1 rounded border border-[#d8d8d1] bg-white px-2 text-[11px] font-semibold text-[#343630] hover:bg-[#f0f0ec]"
                                  >
                                    <MinusCircle size={12} />
                                    Use / Waste
                                  </button>
                                )}
                              <button
                                type="button"
                                onClick={() => openEditBatch(b)}
                                title="Edit lot expiry, opened date, or status"
                                className="inline-flex h-7 w-7 items-center justify-center rounded text-[#555750] hover:bg-[#f0f0ec]"
                              >
                                <Pencil size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 4. Darkroom assignments */}
            <section className="rounded-lg border border-[#e0e0da] bg-white">
              <div className="border-b border-[#eeeeea] bg-[#fafaf8] px-4 py-3">
                <div className="flex items-center gap-2">
                  <Link2 size={15} className="text-[#39724b]" />
                  <h3 className="text-sm font-semibold text-[#20221f]">
                    Darkroom assignments ({assignments.length})
                  </h3>
                </div>
                <p className="mt-0.5 text-xs text-[#64665f]">
                  Assign this chemical to darkrooms where photographers can book or use it.
                </p>
              </div>

              <div className="space-y-3 p-4">
                {assignmentError && (
                  <p
                    role="alert"
                    className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-xs text-[#9c4339]"
                  >
                    {assignmentError}
                  </p>
                )}

                {assignmentsLoading ? (
                  <p className="text-xs text-[#777973]">Loading darkroom assignments…</p>
                ) : assignments.length === 0 ? (
                  <p className="text-xs text-[#777973]">
                    Not assigned to any darkroom yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#eeeeea] rounded-md border border-[#eeeeea]">
                    {assignments.map((row) => (
                      <li
                        key={row.darkroomId}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[#20221f]">
                            {row.darkroomName}
                          </p>
                          <p className="text-xs text-[#64665f]">
                            {row.isIncludedInSpaceRate
                              ? "Included in darkroom rate"
                              : "Paid add-on per unit"}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={assignmentBusy}
                            onClick={() => void handleToggleIncludedRate(row)}
                            className="rounded-md border border-[#d8d8d1] bg-white px-2.5 py-1 text-xs font-medium text-[#343630] hover:bg-[#f0f0ec] disabled:opacity-50"
                          >
                            {row.isIncludedInSpaceRate ? "Set paid add-on" : "Include in rate"}
                          </button>
                          <button
                            type="button"
                            disabled={assignmentBusy}
                            onClick={() => void handleRemoveDarkroom(row.darkroomId)}
                            aria-label={`Remove ${row.darkroomName}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#a34d42] hover:bg-[#fbefed] disabled:opacity-50"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {unassignedDarkrooms.length > 0 && (
                  <form
                    onSubmit={(event) => void handleAssignDarkroom(event)}
                    className="flex flex-wrap items-center gap-2.5 rounded-md border border-[#e8e8e2] bg-[#fafaf8] p-3"
                  >
                    <select
                      aria-label="Select darkroom to assign"
                      value={selectedDarkroomId}
                      onChange={(event) => setSelectedDarkroomId(event.target.value)}
                      className="h-9 min-w-44 flex-1 rounded-md border border-[#d8d8d1] bg-white px-3 text-xs text-[#343630] outline-none focus:border-[#39724b]"
                    >
                      {unassignedDarkrooms.map((dr) => (
                        <option key={dr.spaceId} value={dr.spaceId}>
                          {dr.name}
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#343630]">
                      <input
                        type="checkbox"
                        checked={includedInRate}
                        onChange={(event) => setIncludedInRate(event.target.checked)}
                        className="h-3.5 w-3.5 rounded border-[#d8d8d1] accent-[#39724b]"
                      />
                      Included in rate
                    </label>
                    <button
                      type="submit"
                      disabled={assignmentBusy || !selectedDarkroomId}
                      className="inline-flex h-9 items-center gap-1 rounded-md bg-[#39724b] px-3 text-xs font-semibold text-white hover:bg-[#2f603e] disabled:opacity-50"
                    >
                      <Plus size={13} />
                      Assign darkroom
                    </button>
                  </form>
                )}
              </div>
            </section>
          </div>

          <ModalActions className="px-5 py-4 sm:px-6">
            <Button
              type="button"
              variant="outlinePrimary"
              onClick={() => onAdjustStock(chemical)}
            >
              Adjust stock
            </Button>
            {onEdit && (
              <Button
                type="button"
                variant="outlinePrimary"
                onClick={() => onEdit(chemical)}
              >
                Edit
              </Button>
            )}
            <Button type="button" variant="dark" onClick={onClose}>
              Close
            </Button>
          </ModalActions>
        </section>
      </div>

      {/* Sub-modal: Add Chemical Lot */}
      {addingBatch && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-[#171815]/45 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !batchSaving) setAddingBatch(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-lg border border-[#e0e0da] bg-white p-5 shadow-xl"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#eeeeea] pb-3">
              <h3 className="text-base font-semibold text-[#20221f]">
                Receive chemical lot
              </h3>
              <button
                type="button"
                onClick={() => setAddingBatch(false)}
                className="flex h-7 w-7 items-center justify-center rounded text-[#64665f] hover:bg-[#f0f0ec]"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateBatch(e)} className="mt-3.5 space-y-3">
              {batchError && (
                <p role="alert" className="rounded bg-[#fbefed] px-3 py-2 text-xs text-[#9c4339]">
                  {batchError}
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-medium text-[#343630]">
                  Lot / batch code (optional)
                  <input
                    maxLength={50}
                    value={newBatchNumber}
                    onChange={(e) => setNewBatchNumber(e.target.value)}
                    placeholder="Auto if blank"
                    className={`${inputClass} font-mono uppercase`}
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium text-[#343630]">
                  <span>
                    Quantity ({chemical.stockUnit}) <span className="text-[#a34d42]">*</span>
                  </span>
                  <input
                    type="number"
                    required
                    min={0.001}
                    step="0.001"
                    value={newBatchQty}
                    onChange={(e) => setNewBatchQty(e.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium text-[#343630]">
                  <span>
                    Unit cost (VND) <span className="text-[#a34d42]">*</span>
                  </span>
                  <input
                    type="number"
                    required
                    min={0}
                    step="0.01"
                    value={newBatchCost}
                    onChange={(e) => setNewBatchCost(e.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium text-[#343630]">
                  <span>
                    Expiry date <span className="text-[#a34d42]">*</span>
                  </span>
                  <input
                    type="date"
                    required
                    value={newBatchExpiresOn}
                    onChange={(e) => setNewBatchExpiresOn(e.target.value)}
                    className={inputClass}
                  />
                </label>
              </div>
              <label className="grid gap-1 text-xs font-medium text-[#343630]">
                Opened shelf-life days (optional, 1–3650)
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={newBatchShelfLifeDays}
                  onChange={(e) => setNewBatchShelfLifeDays(e.target.value)}
                  placeholder="e.g. 90 days after unsealing"
                  className={inputClass}
                />
              </label>
              <label className="grid gap-1 text-xs font-medium text-[#343630]">
                Supplier / PO reference (optional)
                <input
                  maxLength={255}
                  value={newBatchSupplier}
                  onChange={(e) => setNewBatchSupplier(e.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="grid gap-1 text-xs font-medium text-[#343630]">
                Note (optional)
                <input
                  maxLength={1000}
                  value={newBatchNote}
                  onChange={(e) => setNewBatchNote(e.target.value)}
                  className={inputClass}
                />
              </label>
              <ModalActions>
                <Button type="button" size="sm" variant="secondary" onClick={() => setAddingBatch(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" variant="primary" disabled={batchSaving}>
                  {batchSaving ? "Saving…" : "Add lot"}
                </Button>
              </ModalActions>
            </form>
          </section>
        </div>
      )}

      {/* Sub-modal: Edit Chemical Lot */}
      {editingBatch && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-[#171815]/45 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !batchSaving) setEditingBatch(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-lg border border-[#e0e0da] bg-white p-5 shadow-xl"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#eeeeea] pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#20221f]">
                  Update chemical lot
                </h3>
                <p className="font-mono text-xs text-[#64665f]">
                  {editingBatch.batchNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingBatch(null)}
                className="flex h-7 w-7 items-center justify-center rounded text-[#64665f] hover:bg-[#f0f0ec]"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={(e) => void handleUpdateBatch(e)} className="mt-3.5 space-y-3">
              {batchError && (
                <p role="alert" className="rounded bg-[#fbefed] px-3 py-2 text-xs text-[#9c4339]">
                  {batchError}
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-medium text-[#343630]">
                  <span>
                    Sealed expiry date <span className="text-[#a34d42]">*</span>
                  </span>
                  <input
                    type="date"
                    required
                    value={editExpiresOn}
                    onChange={(e) => setEditExpiresOn(e.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium text-[#343630]">
                  Status
                  <select
                    value={editBatchStatus}
                    onChange={(e) =>
                      setEditBatchStatus(e.target.value as ProviderChemicalBatchStatus)
                    }
                    className={inputClass}
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                    <option value="EXPIRED">EXPIRED</option>
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-medium text-[#343630]">
                  Opened date (optional)
                  <input
                    type="date"
                    value={editOpenedDate}
                    onChange={(e) => setEditOpenedDate(e.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium text-[#343630]">
                  Opened shelf-life (days)
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    value={editShelfLifeDays}
                    onChange={(e) => setEditShelfLifeDays(e.target.value)}
                    className={inputClass}
                  />
                </label>
              </div>
              <label className="grid gap-1 text-xs font-medium text-[#343630]">
                Status note (optional)
                <input
                  maxLength={1000}
                  value={editBatchNote}
                  onChange={(e) => setEditBatchNote(e.target.value)}
                  placeholder="e.g. Mixed 1+1 working solution"
                  className={inputClass}
                />
              </label>
              <ModalActions>
                <Button type="button" size="sm" variant="secondary" onClick={() => setEditingBatch(null)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" variant="primary" disabled={batchSaving}>
                  {batchSaving ? "Saving…" : "Save lot"}
                </Button>
              </ModalActions>
            </form>
          </section>
        </div>
      )}

      {/* Sub-modal: Consume / Waste from Specific Lot */}
      {movingBatch && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-[#171815]/45 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !batchSaving) setMovingBatch(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-lg border border-[#e0e0da] bg-white p-5 shadow-xl"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#eeeeea] pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#20221f]">
                  Use or waste from lot
                </h3>
                <p className="font-mono text-xs text-[#64665f]">
                  {movingBatch.batchNumber} · Remaining: {movingBatch.remainingQuantity}{" "}
                  {chemical.stockUnit}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMovingBatch(null)}
                className="flex h-7 w-7 items-center justify-center rounded text-[#64665f] hover:bg-[#f0f0ec]"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={(e) => void handleBatchMovement(e)} className="mt-3.5 space-y-3">
              {batchError && (
                <p role="alert" className="rounded bg-[#fbefed] px-3 py-2 text-xs text-[#9c4339]">
                  {batchError}
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-medium text-[#343630]">
                  Movement type
                  <select
                    value={moveType}
                    onChange={(e) =>
                      setMoveType(e.target.value as ProviderChemicalBatchMovementType)
                    }
                    className={inputClass}
                  >
                    <option value="CONSUMPTION">CONSUMPTION (darkroom use)</option>
                    <option value="WASTE">WASTE (oxidized / discarded)</option>
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-medium text-[#343630]">
                  Quantity ({chemical.stockUnit})
                  <input
                    type="number"
                    required
                    min={0.001}
                    max={movingBatch.remainingQuantity}
                    step="0.001"
                    value={moveQty}
                    onChange={(e) => setMoveQty(e.target.value)}
                    className={inputClass}
                  />
                </label>
              </div>
              <label className="grid gap-1 text-xs font-medium text-[#343630]">
                Note (optional)
                <input
                  maxLength={1000}
                  value={moveNote}
                  onChange={(e) => setMoveNote(e.target.value)}
                  placeholder="e.g. Developed 4 rolls of 120 Tri-X 400"
                  className={inputClass}
                />
              </label>
              <ModalActions>
                <Button type="button" size="sm" variant="secondary" onClick={() => setMovingBatch(null)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" variant="primary" disabled={batchSaving}>
                  {batchSaving ? "Recording…" : "Confirm"}
                </Button>
              </ModalActions>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
