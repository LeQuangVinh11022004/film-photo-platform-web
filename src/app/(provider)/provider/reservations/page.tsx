"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import axios from "axios";
import { ArrowUpDown, Eye, LogIn, LogOut, UserX } from "lucide-react";
import { PageHeader } from "@/shared/components/PageHeader";
import { Pagination } from "@/shared/components/Pagination";
import {
  cancelProviderBooking,
  checkInProviderBookingSegment,
  checkOutProviderBookingSegment,
  getProviderBooking,
  listProviderBookingAllocations,
  listProviderBookings,
  markProviderBookingNoShow,
  reallocateProviderBookingSchedule,
} from "@/features/provider-reservation/api";
import type {
  ProviderBooking,
  ProviderBookingAllocation,
  ProviderBookingCancellation,
  ReallocationSlotOption,
} from "@/features/provider-reservation";
import {
  listMyProviderSpaceAvailability,
  listMyProviderSpaces,
} from "@/features/provider-space/api";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import {
  formatDisplayDateTime,
  formatDisplayDateTimeRange,
  parseUtcIsoDate,
} from "@/shared/utils/scheduleTimezone";

const ReservationDetailsModal = dynamic(
  () =>
    import("@/features/provider-reservation/components/ReservationDetailsModal").then(
      (m) => m.ReservationDetailsModal,
    ),
  { ssr: false },
);
const ReservationNoShowModal = dynamic(
  () =>
    import("@/features/provider-reservation/components/ReservationNoShowModal").then(
      (m) => m.ReservationNoShowModal,
    ),
  { ssr: false },
);

const pageSize = 5;
const fetchPageSize = 100;
const VIETNAM_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;
const fieldClassName =
  "h-10 rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

type ReservationSortMode = "bookingDate" | "createdAt";

function bookingSlotToUtcMs(date: string, time: string): number | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const timeMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(time.trim());
  if (!dateMatch || !timeMatch) return null;
  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const second = timeMatch[3] ? Number(timeMatch[3]) : 0;
  return Date.UTC(year, month - 1, day, hour, minute, second) - VIETNAM_UTC_OFFSET_MS;
}

function createdAtToMs(value: string): number {
  return parseUtcIsoDate(value)?.getTime() ?? 0;
}

/**
 * Default sort priority by bookingDate:
 * 0: Ongoing right now (or IN_PROGRESS)
 * 1: Upcoming (soonest first)
 * 2: Past (most recently passed first)
 * 3: Cancelled (most recently created/updated first)
 */
function getBookingPriority(reservation: ProviderBooking, nowMs: number): {
  bucket: number;
  startMs: number;
  endMs: number;
  createdMs: number;
} {
  const normalizedStatus = reservation.status.toUpperCase();
  const startMs = bookingSlotToUtcMs(reservation.bookingDate, reservation.startTime) ?? 0;
  const rawEndMs = bookingSlotToUtcMs(reservation.bookingDate, reservation.endTime);
  const endMs = rawEndMs != null && rawEndMs >= startMs ? rawEndMs : startMs;
  const createdMs = createdAtToMs(reservation.createdAt);

  if (normalizedStatus === "CANCELLED") {
    return { bucket: 3, startMs, endMs, createdMs };
  }
  if (normalizedStatus === "IN_PROGRESS" || (startMs <= nowMs && nowMs <= endMs)) {
    return { bucket: 0, startMs, endMs, createdMs };
  }
  if (startMs > nowMs) {
    return { bucket: 1, startMs, endMs, createdMs };
  }
  return { bucket: 2, startMs, endMs, createdMs };
}

function sortReservations(
  items: ProviderBooking[],
  sortMode: ReservationSortMode,
  nowMs: number,
): ProviderBooking[] {
  if (sortMode === "createdAt") {
    return [...items].sort((a, b) => createdAtToMs(b.createdAt) - createdAtToMs(a.createdAt));
  }

  return [...items].sort((a, b) => {
    const pa = getBookingPriority(a, nowMs);
    const pb = getBookingPriority(b, nowMs);
    if (pa.bucket !== pb.bucket) return pa.bucket - pb.bucket;

    if (pa.bucket === 0 || pa.bucket === 1) {
      if (pa.startMs !== pb.startMs) return pa.startMs - pb.startMs;
      if (pa.endMs !== pb.endMs) return pa.endMs - pb.endMs;
      return pb.createdMs - pa.createdMs;
    }

    if (pa.bucket === 2) {
      if (pa.endMs !== pb.endMs) return pb.endMs - pa.endMs;
      if (pa.startMs !== pb.startMs) return pb.startMs - pa.startMs;
      return pb.createdMs - pa.createdMs;
    }

    if (pa.createdMs !== pb.createdMs) return pb.createdMs - pa.createdMs;
    return pb.startMs - pa.startMs;
  });
}

async function fetchAllProviderBookings(status?: string): Promise<{
  items: ProviderBooking[];
  totalItems: number;
}> {
  const firstPage = await listProviderBookings({
    status: status || undefined,
    page: 1,
    pageSize: fetchPageSize,
  });
  let rawItems = firstPage.items;
  if (firstPage.totalPages > 1) {
    const remainingPages = await Promise.all(
      Array.from({ length: firstPage.totalPages - 1 }, (_, index) =>
        listProviderBookings({
          status: status || undefined,
          page: index + 2,
          pageSize: fetchPageSize,
        }),
      ),
    );
    rawItems = [firstPage.items, ...remainingPages.map((p) => p.items)].flat();
  }
  const seen = new Set<string>();
  const items: ProviderBooking[] = [];
  for (const item of rawItems) {
    if (!seen.has(item.bookingId)) {
      seen.add(item.bookingId);
      items.push(item);
    }
  }
  return { items, totalItems: firstPage.totalItems };
}

function statusClass(status: string) {
  if (["CONFIRMED", "IN_PROGRESS", "COMPLETED"].includes(status.toUpperCase())) return "bg-[#e5f0e8] text-[#39724b]";
  if (status.toUpperCase() === "AWAITING_DEPOSIT") return "bg-[#f8edd9] text-[#93651e]";
  return "bg-[#f5e4e1] text-[#a34d42]";
}

function statusLabel(status: string) {
  return status.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatMoney(value: number) {
  return `${value.toLocaleString("vi-VN")} VND`;
}

function displayTime(value: string) {
  return value.slice(0, 5);
}

function formatCreatedAt(value: string) {
  return formatDisplayDateTime(value);
}

function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    return data?.message ?? (error.response ? "The request failed. Please try again." : "Cannot reach the backend. Check that the API is running.");
  }
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function exportReservations(rows: ProviderBooking[]) {
  const header = [
    "Booking ID",
    "Start time",
    "End time",
    "Total amount",
    "Status",
    "Created at",
  ];
  const csv = [
    header,
    ...rows.map((item) => [
      item.bookingId,
      `${item.bookingDate} ${displayTime(item.startTime)}`,
      `${item.bookingDate} ${displayTime(item.endTime)}`,
      item.totalAmount,
      statusLabel(item.status),
      formatCreatedAt(item.createdAt),
    ]),
  ]
    .map((row) =>
      row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","),
    )
    .join("\n");
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "reservations.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export default function ReservationsPage() {
  const revalidationVersion = useApiRevalidationVersion();
  const { messages } = useProviderLanguage();
  const res = messages.reservations;
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [sortMode, setSortMode] = useState<ReservationSortMode>("bookingDate");
  const [sortReferenceNowMs, setSortReferenceNowMs] = useState<number>(() => Date.now());
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [reservations, setReservations] = useState<ProviderBooking[]>([]);
  const [allReservationsCount, setAllReservationsCount] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [confirmedCount, setConfirmedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [decisionError, setDecisionError] = useState("");
  const [savingAction, setSavingAction] = useState(false);
  const [actionNeedsRefresh, setActionNeedsRefresh] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const [cancellation, setCancellation] = useState<ProviderBookingCancellation | null>(null);
  const [selectedReservation, setSelectedReservation] = useState<ProviderBooking | null>(null);
  const [allocations, setAllocations] = useState<ProviderBookingAllocation[]>([]);
  const [spaceSlots, setSpaceSlots] = useState<ReallocationSlotOption[]>([]);
  const [allocationsLoading, setAllocationsLoading] = useState(false);
  const [reallocatingId, setReallocatingId] = useState<string | null>(null);
  const [selectedSlotBySchedule, setSelectedSlotBySchedule] = useState<Record<string, string>>({});
  const [rowActionBookingId, setRowActionBookingId] = useState<string | null>(null);
  const [noShowTarget, setNoShowTarget] = useState<ProviderBooking | null>(null);
  const [noShowError, setNoShowError] = useState("");
  const [markingNoShow, setMarkingNoShow] = useState(false);
  const selectedBookingId = selectedReservation?.bookingId;

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchAllProviderBookings(status || undefined),
      status
        ? listProviderBookings({ page: 1, pageSize: 1 })
        : Promise.resolve(null),
      listProviderBookings({ status: "AWAITING_DEPOSIT", page: 1, pageSize: 1 }),
      listProviderBookings({ status: "CONFIRMED", page: 1, pageSize: 1 }),
    ]).then(([queue, allQueue, pending, confirmed]) => {
      if (cancelled) return;
      setReservations(queue.items);
      setSortReferenceNowMs(Date.now());
      setAllReservationsCount(allQueue ? allQueue.totalItems : queue.totalItems);
      setPendingCount(pending.totalItems);
      setConfirmedCount(confirmed.totalItems);
      setError("");
    }).catch((requestError: unknown) => {
      if (!cancelled) setError(errorMessage(requestError));
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [reloadKey, status, revalidationVersion]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSortReferenceNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!selectedBookingId || savingAction || reallocatingId !== null) return;
    let cancelled = false;
    listProviderBookingAllocations(selectedBookingId)
      .then((items) => { if (!cancelled) setAllocations(items); })
      .catch((requestError: unknown) => { if (!cancelled) setDecisionError(errorMessage(requestError)); });
    return () => { cancelled = true; };
  }, [selectedBookingId, revalidationVersion, savingAction, reallocatingId]);

  async function loadReallocationOptions(bookingDate: string): Promise<ReallocationSlotOption[]> {
    const spacesResult = await listMyProviderSpaces({ status: "ACTIVE", page: 1, pageSize: 100 });
    const activeSpaces = spacesResult.items ?? [];
    const results = await Promise.allSettled(
      activeSpaces.map(async (space) => {
        const slots = await listMyProviderSpaceAvailability(space.spaceId, {
          fromDate: bookingDate,
          toDate: bookingDate,
        });
        return slots.map((slot) => ({
          ...slot,
          spaceName: space.name,
          spaceType: space.type.toUpperCase(),
        }));
      }),
    );
    const merged: ReallocationSlotOption[] = [];
    for (const r of results) {
      if (r.status === "fulfilled") merged.push(...r.value);
    }
    return merged;
  }

  async function openReservation(bookingId: string) {
    setError("");
    setDecisionError("");
    setActionMessage("");
    setCancellation(null);
    setActionNeedsRefresh(false);
    setAllocations([]);
    setSpaceSlots([]);
    setSelectedSlotBySchedule({});
    setAllocationsLoading(true);
    try {
      const [booking, allocs] = await Promise.all([
        getProviderBooking(bookingId),
        listProviderBookingAllocations(bookingId),
      ]);
      setSelectedReservation(booking);
      setAllocations(allocs);
      if (booking.status.toUpperCase() === "CONFIRMED") {
        try {
          const slots = await loadReallocationOptions(booking.bookingDate);
          setSpaceSlots(slots);
        } catch (requestError) {
          setDecisionError(`Could not load availability for reallocation: ${errorMessage(requestError)}`);
        }
      }
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setAllocationsLoading(false);
    }
  }

  async function handleReallocate(scheduleId: string) {
    if (!selectedReservation) return;
    const availabilityId = selectedSlotBySchedule[scheduleId];
    if (!availabilityId) return;
    setReallocatingId(scheduleId);
    setDecisionError("");
    setActionMessage("");
    try {
      const updatedBooking = await reallocateProviderBookingSchedule(
        selectedReservation.bookingId,
        scheduleId,
        availabilityId,
      );
      setSelectedReservation(updatedBooking);
      setSelectedSlotBySchedule((cur) => ({ ...cur, [scheduleId]: "" }));
      const [refreshedAllocs, refreshedSlots] = await Promise.all([
        listProviderBookingAllocations(selectedReservation.bookingId),
        loadReallocationOptions(updatedBooking.bookingDate),
      ]);
      setAllocations(refreshedAllocs);
      setSpaceSlots(refreshedSlots);
      setActionMessage("Schedule reallocated successfully.");
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setDecisionError(errorMessage(requestError));
    } finally {
      setReallocatingId(null);
    }
  }

  async function handleCancelSelectedBooking() {
    if (!selectedReservation) return;
    if (!window.confirm(res.confirmCancel)) return;
    const bookingId = selectedReservation.bookingId;
    setSavingAction(true);
    setDecisionError("");
    setActionMessage("");
    try {
      setCancellation(await cancelProviderBooking(bookingId));
      setActionMessage(res.actionSucceeded);
      setActionNeedsRefresh(true);
      setReloadKey((key) => key + 1);
      try {
        const [booking, refreshedAllocs] = await Promise.all([
          getProviderBooking(bookingId),
          listProviderBookingAllocations(bookingId),
        ]);
        setSelectedReservation(booking);
        setAllocations(refreshedAllocs);
        setActionNeedsRefresh(false);
      } catch {
        setDecisionError(res.refreshFailed);
      }
    } catch (requestError) {
      setDecisionError(errorMessage(requestError));
    } finally {
      setSavingAction(false);
    }
  }

  async function handleRowCheckInOut(
    reservation: ProviderBooking,
    action: "check-in" | "check-out",
  ) {
    const confirmation =
      action === "check-in" ? res.confirmCheckIn : res.confirmCheckOut;
    if (!window.confirm(confirmation)) return;
    setRowActionBookingId(reservation.bookingId);
    setError("");
    try {
      const allocations = await listProviderBookingAllocations(reservation.bookingId, true);
      const eligible = allocations.filter((allocation) => action === "check-in" ? allocation.canCheckIn : allocation.canCheckOut);
      if (eligible.length !== 1) {
        throw new Error("No unique eligible schedule was found. Open booking details to review the available actions.");
      }
      if (action === "check-in") {
        await checkInProviderBookingSegment(reservation.bookingId, eligible[0].scheduleId);
      } else {
        await checkOutProviderBookingSegment(reservation.bookingId, eligible[0].scheduleId);
      }
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setRowActionBookingId(null);
    }
  }

  async function handleSegmentAction(action: "check-in" | "check-out", scheduleId: string) {
    if (!selectedReservation) return;
    if (!window.confirm(action === "check-in" ? res.confirmCheckIn : res.confirmCheckOut)) return;
    const bookingId = selectedReservation.bookingId;
    setSavingAction(true);
    setDecisionError("");
    setActionMessage("");
    try {
      if (action === "check-in") await checkInProviderBookingSegment(bookingId, scheduleId);
      else await checkOutProviderBookingSegment(bookingId, scheduleId);
      setActionMessage(res.actionSucceeded);
      setActionNeedsRefresh(true);
      setReloadKey((key) => key + 1);
      try {
        const [booking, refreshedAllocs] = await Promise.all([
          getProviderBooking(bookingId),
          listProviderBookingAllocations(bookingId),
        ]);
        setSelectedReservation(booking);
        setAllocations(refreshedAllocs);
        setActionNeedsRefresh(false);
      } catch {
        setDecisionError(res.refreshFailed);
      }
    } catch (requestError) {
      setDecisionError(errorMessage(requestError));
    } finally {
      setSavingAction(false);
    }
  }

  async function handleConfirmNoShow(note: string | null) {
    if (!noShowTarget) return;
    setMarkingNoShow(true);
    setNoShowError("");
    try {
      await markProviderBookingNoShow(noShowTarget.bookingId, note);
      setNoShowTarget(null);
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setNoShowError(errorMessage(requestError));
    } finally {
      setMarkingNoShow(false);
    }
  }

  const sortedFilteredReservations = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const matched = normalizedQuery
      ? reservations.filter((reservation) =>
          `${reservation.bookingId} ${reservation.photographerName} ${reservation.packageName ?? ""} ${reservation.spaceName}`
            .toLowerCase()
            .includes(normalizedQuery),
        )
      : reservations;
    return sortReservations(matched, sortMode, sortReferenceNowMs);
  }, [query, reservations, sortMode, sortReferenceNowMs]);

  const totalReservations = sortedFilteredReservations.length;
  const totalPages = Math.max(1, Math.ceil(totalReservations / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedReservations = useMemo(() => {
    const startIndex = (safePage - 1) * pageSize;
    return sortedFilteredReservations.slice(startIndex, startIndex + pageSize);
  }, [safePage, sortedFilteredReservations]);

  function handleStatusChange(value: string) {
    setLoading(true);
    setPage(1);
    setStatus(value);
  }

  function handleQueryChange(value: string) {
    setQuery(value);
    setPage(1);
  }

  function handleToggleSortMode() {
    setSortReferenceNowMs(Date.now());
    setSortMode((current) => (current === "bookingDate" ? "createdAt" : "bookingDate"));
    setPage(1);
  }

  return (
    <div className="mx-auto max-w-375">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <PageHeader
            eyebrow={messages.common.providerWorkspace}
            title={res.title}
            description={res.description}
          />
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:pt-2">
          <button
            type="button"
            onClick={() => exportReservations(sortedFilteredReservations)}
            className="h-9 rounded-md bg-[#20221f] px-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#393b36]">
            {messages.common.exportCsv}
          </button>
        </div>
      </div>

      <section
        aria-label="Reservation summary"
        className="-mt-2 grid gap-3 sm:grid-cols-3">
        {[
          {
            label: "Total reservations",
            value: allReservationsCount.toString(),
            helper: "Bookings in your provider account",
          },
          {
            label: "Awaiting deposit",
            value: pendingCount.toString(),
            helper: "Bookings awaiting deposit payment",
          },
          {
            label: "Confirmed bookings",
            value: confirmedCount.toString(),
            helper: "Bookings confirmed by the platform",
          },
        ].map((metric) => (
          <article
            key={metric.label}
            className="rounded-lg border border-[#e0e0da] bg-white p-4">
            <p className="text-sm text-[#686a64]">{metric.label}</p>
            <p className="mt-2 text-2xl font-semibold text-[#20221f]">
              {metric.value}
            </p>
            <p className="mt-1 text-xs text-[#858680]">{metric.helper}</p>
          </article>
        ))}
      </section>

      {error && <p role="alert" className="mt-4 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-4 py-3 text-sm text-[#9c4339]">{error}</p>}

      <section className="mt-4 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h2 className="text-base font-semibold text-[#20221f]">
              Reservation queue
            </h2>
            <p className="mt-1 text-sm text-[#777973]">
              Showing {paginatedReservations.length} on this page of {totalReservations}{" "}
              reservations
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-[minmax(180px,260px)_150px_auto]">
            <label className="sr-only" htmlFor="reservation-search">
              Search reservations
            </label>
            <input
              id="reservation-search"
              value={query}
              onChange={(event) => handleQueryChange(event.target.value)}
              placeholder="Search booking, photographer or space..."
              className={fieldClassName}
            />
            <label className="sr-only" htmlFor="reservation-status">
              Filter by status
            </label>
            <select
              id="reservation-status"
              value={status}
              onChange={(event) => handleStatusChange(event.target.value)}
              className={fieldClassName}>
              <option value="">All statuses</option>
              <option value="AWAITING_DEPOSIT">Awaiting deposit</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="IN_PROGRESS">In progress</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="COMPLETED">Completed</option>
              <option value="NO_SHOW">No show</option>
            </select>
            <button
              type="button"
              onClick={handleToggleSortMode}
              aria-pressed={sortMode === "createdAt"}
              title={
                sortMode === "createdAt"
                  ? "Sorting by most recently created/cancelled. Click to switch back to booking schedule priority."
                  : "Sort by createdAt (most recently booked/cancelled first)"
              }
              className={`inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors ${
                sortMode === "createdAt"
                  ? "border-[#39724b] bg-[#e5f0e8] text-[#2f603e]"
                  : "border-[#d8d8d1] bg-white text-[#343630] hover:bg-[#f3f5ef]"
              }`}>
              <ArrowUpDown size={15} />
              <span>{sortMode === "createdAt" ? "Newest created" : "Sort by created"}</span>
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-275 border-collapse text-left">
            <thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#777973]">
              <tr>
                <th className="px-5 py-3">Booking</th>
                <th className="px-4 py-3">Photographer</th>
                <th className="px-4 py-3">Package</th>
                <th className="px-4 py-3">Space</th>
                <th className="px-4 py-3">Schedule</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eeeeea]">
              {loading && <tr><td colSpan={8} className="px-5 py-12 text-center text-sm text-[#777973]">Loading reservations…</td></tr>}
              {!loading && paginatedReservations.map((reservation) => {
                const normalizedStatus = reservation.status.toUpperCase();
                const startMs = bookingSlotToUtcMs(
                  reservation.bookingDate,
                  reservation.startTime,
                );
                const rawEndMs = bookingSlotToUtcMs(
                  reservation.bookingDate,
                  reservation.endTime,
                );
                const endMs =
                  rawEndMs != null && startMs != null && rawEndMs >= startMs
                    ? rawEndMs
                    : startMs;
                const hasCheckedIn =
                  Boolean(reservation.checkInAt) ||
                  normalizedStatus === "IN_PROGRESS";
                const hasCheckedOut =
                  Boolean(reservation.checkOutAt) ||
                  normalizedStatus === "COMPLETED";
                const canCheckIn =
                  normalizedStatus === "CONFIRMED" &&
                  !hasCheckedIn &&
                  startMs != null &&
                  sortReferenceNowMs >= startMs &&
                  (endMs == null || sortReferenceNowMs <= endMs);
                const canCheckOut =
                  (normalizedStatus === "CONFIRMED" ||
                    normalizedStatus === "IN_PROGRESS") &&
                  hasCheckedIn &&
                  !hasCheckedOut;
                const canMarkNoShow =
                  normalizedStatus === "CONFIRMED" &&
                  !hasCheckedIn &&
                  endMs != null &&
                  sortReferenceNowMs > endMs;
                const isRowBusy = rowActionBookingId === reservation.bookingId;

                return (
                <tr
                  key={reservation.bookingId}
                  className="transition-colors hover:bg-[#fcfcfa]">
                  <td className="px-5 py-3.5">
                    <p
                      className="font-mono text-sm font-semibold text-[#292b27]"
                      title={reservation.bookingId}>
                      #{reservation.bookingId.slice(0, 8)}
                    </p>
                    <p className="mt-0.5 text-xs text-[#777973]">
                      {formatCreatedAt(reservation.createdAt)}
                    </p>
                  </td>
                  <td className="px-4 py-3.5">
                    <p className="text-sm text-[#4c4e48]">
                      {reservation.photographerName}
                    </p>
                    {/* <p className="mt-0.5 text-xs text-[#777973]">
                      {reservation.photographerId}
                    </p> */}
                  </td>
                  <td className="px-4 py-3.5 text-sm text-[#686a64]">
                    {reservation.packageName || "—"}
                  </td>
                  <td className="px-4 py-3.5 text-sm text-[#686a64]">
                    {reservation.spaceName}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap text-sm text-[#686a64]">
                    {formatDisplayDateTimeRange(
                      reservation.bookingDate,
                      reservation.startTime,
                      reservation.endTime,
                    )}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap text-sm font-medium text-[#343630]">
                    {formatMoney(reservation.totalAmount)}
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(reservation.status)}`}>
                      {statusLabel(reservation.status)}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {canCheckIn && (
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() =>
                            void handleRowCheckInOut(reservation, "check-in")
                          }
                          title={res.checkIn}
                          aria-label={`${res.checkIn} ${reservation.photographerName}`}
                          className="inline-flex h-8 items-center gap-1 rounded-md bg-[#39724b] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#2f603e] disabled:opacity-50">
                          <LogIn size={13} />
                          <span>{res.checkIn}</span>
                        </button>
                      )}
                      {canCheckOut && (
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() =>
                            void handleRowCheckInOut(reservation, "check-out")
                          }
                          title={res.checkOut}
                          aria-label={`${res.checkOut} ${reservation.photographerName}`}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#39724b] bg-[#eef7ef] px-2.5 text-xs font-semibold text-[#2f603e] transition-colors hover:bg-[#dfeee1] disabled:opacity-50">
                          <LogOut size={13} />
                          <span>{res.checkOut}</span>
                        </button>
                      )}
                      {canMarkNoShow && (
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => {
                            setNoShowError("");
                            setNoShowTarget(reservation);
                          }}
                          title={res.markNoShow}
                          aria-label={`${res.markNoShow} ${reservation.photographerName}`}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-2.5 text-xs font-semibold text-[#a34d42] transition-colors hover:bg-[#f5dfdb] disabled:opacity-50">
                          <UserX size={13} />
                          <span>{res.markNoShow}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void openReservation(reservation.bookingId)}
                        title="View details"
                        aria-label={`View booking ${reservation.bookingId}`}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-[#39724b] hover:bg-[#e5f0e8]">
                        <Eye size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
                );
              })}
              {!loading && paginatedReservations.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-12 text-center text-sm text-[#777973]">
                    No reservations match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-[#e8e8e2] px-5 py-4"><Pagination currentPage={safePage} totalItems={totalReservations} itemsPerPage={pageSize} onPageChange={(nextPage) => setPage(nextPage)} /></div>
      </section>

      {selectedReservation && (
        <ReservationDetailsModal
          reservation={selectedReservation}
          allocations={allocations}
          allocationsLoading={allocationsLoading}
          spaceSlots={spaceSlots}
          selectedSlotBySchedule={selectedSlotBySchedule}
          reallocatingId={reallocatingId}
          savingAction={savingAction}
          actionNeedsRefresh={actionNeedsRefresh}
          actionMessage={actionMessage}
          decisionError={decisionError}
          cancellation={cancellation}
          onSelectSlot={(scheduleId, availabilityId) =>
            setSelectedSlotBySchedule((cur) => ({
              ...cur,
              [scheduleId]: availabilityId,
            }))
          }
          onReallocate={(scheduleId) => void handleReallocate(scheduleId)}
          onSegmentAction={(action, scheduleId) => void handleSegmentAction(action, scheduleId)}
          onCancelBooking={() => void handleCancelSelectedBooking()}
          onClose={() => {
            setSelectedReservation(null);
            setDecisionError("");
          }}
        />
      )}

      {noShowTarget && (
        <ReservationNoShowModal
          key={`reservation-no-show-${noShowTarget.bookingId}`}
          reservation={noShowTarget}
          submitting={markingNoShow}
          error={noShowError || undefined}
          onClose={() => {
            if (!markingNoShow) {
              setNoShowTarget(null);
              setNoShowError("");
            }
          }}
          onConfirm={(note) => void handleConfirmNoShow(note)}
        />
      )}
    </div>
  );
}
