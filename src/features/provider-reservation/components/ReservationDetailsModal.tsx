"use client";

import Link from "next/link";
import type { ProviderSpaceAvailability } from "@/features/provider-space";
import type {
  ProviderBooking,
  ProviderBookingAllocation,
  ProviderBookingCancellation,
} from "@/features/provider-reservation";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { Button, ModalActions } from "@/shared/components/Button";
import {
  formatDisplayDate,
  formatDisplayDateTime,
  formatUtcIsoWindowLocal,
  utcIsoToLocalParts,
} from "@/shared/utils/scheduleTimezone";

export type ReallocationSlotOption = ProviderSpaceAvailability & {
  spaceName: string;
  spaceType: string;
};

type ReservationDetailsModalProps = {
  reservation: ProviderBooking;
  allocations: ProviderBookingAllocation[];
  allocationsLoading: boolean;
  spaceSlots: ReallocationSlotOption[];
  selectedSlotBySchedule: Record<string, string>;
  reallocatingId: string | null;
  savingAction: boolean;
  actionNeedsRefresh: boolean;
  actionMessage: string;
  decisionError: string;
  cancellation: ProviderBookingCancellation | null;
  onSelectSlot: (scheduleId: string, availabilityId: string) => void;
  onReallocate: (scheduleId: string) => void;
  onSegmentAction: (action: "check-in" | "check-out", scheduleId: string) => void;
  onCancelBooking: () => void;
  onClose: () => void;
};

function normalizeHHMMSS(value: string) {
  const clean = value.slice(0, 8);
  return clean.length === 5 ? `${clean}:00` : clean;
}

function slotCoversAllocation(
  slot: ProviderSpaceAvailability,
  alloc: ProviderBookingAllocation,
) {
  const startLocal = utcIsoToLocalParts(alloc.startAt);
  const endLocal = utcIsoToLocalParts(alloc.endAt);
  const allocDate = startLocal?.date ?? alloc.startAt.slice(0, 10);
  if (!allocDate || slot.availableDate !== allocDate) return false;
  const allocStartTime = normalizeHHMMSS(
    startLocal?.timeWithSeconds ?? alloc.startAt.slice(11, 19),
  );
  const allocEndTime = normalizeHHMMSS(
    endLocal?.timeWithSeconds ?? alloc.endAt.slice(11, 19),
  );
  if (!allocStartTime || !allocEndTime) return true;
  const slotStart = normalizeHHMMSS(slot.startTime);
  const slotEnd = normalizeHHMMSS(slot.endTime);
  return slotStart <= allocStartTime && slotEnd >= allocEndTime;
}

function statusLabel(status: string) {
  return status
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatMoney(value: number) {
  return `${value.toLocaleString("vi-VN")} VND`;
}

function displayTime(value: string) {
  return value.slice(0, 5);
}

export function ReservationDetailsModal({
  reservation,
  allocations,
  allocationsLoading,
  spaceSlots,
  selectedSlotBySchedule,
  reallocatingId,
  savingAction,
  actionNeedsRefresh,
  actionMessage,
  decisionError,
  cancellation,
  onSelectSlot,
  onReallocate,
  onSegmentAction,
  onCancelBooking,
  onClose,
}: ReservationDetailsModalProps) {
  const { messages } = useProviderLanguage();
  const res = messages.reservations;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/35 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !savingAction) onClose();
      }}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="reservation-detail-title"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg border border-[#e0e0da] bg-white p-6 shadow-xl"
        onMouseDown={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#64665f]">
              {reservation.bookingId}
            </p>
            <h2
              id="reservation-detail-title"
              className="mt-1 text-xl font-semibold text-[#20221f]">
              {reservation.photographerName}
            </h2>
          </div>
          <button
            type="button"
            disabled={savingAction}
            onClick={onClose}
            aria-label="Close reservation details"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-lg text-[#64665f] hover:bg-[#f0f0ec] disabled:opacity-50">
            ×
          </button>
        </div>

        <dl className="mt-6 divide-y divide-[#eeeeea] text-sm">
          {[
            ["Package", reservation.packageName || "—"],
            ["Space", `${reservation.spaceName}`],
            ["Booking date", formatDisplayDate(reservation.bookingDate)],
            ["Start time", displayTime(reservation.startTime)],
            ["End time", displayTime(reservation.endTime)],
            ["Total amount", formatMoney(reservation.totalAmount)],
            ...(reservation.depositAmount != null && reservation.depositAmount > 0
              ? [
                  [
                    "Deposit",
                    `${formatMoney(reservation.depositAmount)}${reservation.depositStatus ? ` (${statusLabel(reservation.depositStatus)})` : ""}`,
                  ],
                ]
              : []),
            ["Status", statusLabel(reservation.status)],
            [
              "Session status",
              statusLabel(reservation.sessionStatus || "NOT_STARTED"),
            ],
            ["Created at", formatDisplayDateTime(reservation.createdAt)],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-3">
              <dt className="text-[#64665f]">{label}</dt>
              <dd className="max-w-[65%] text-right font-medium text-[#343630]">
                {value}
              </dd>
            </div>
          ))}
        </dl>

        {reservation.equipment.length > 0 && (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-[#343630]">Equipment</h3>
            <ul className="mt-2 space-y-1 text-sm text-[#686a64]">
              {reservation.equipment.map((item) => (
                <li key={item.equipmentId}>
                  {item.name} × {item.quantity}
                </li>
              ))}
            </ul>
          </div>
        )}

        {reservation.chemicals && reservation.chemicals.length > 0 && (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-[#343630]">Chemicals</h3>
            <ul className="mt-2 space-y-1 text-sm text-[#686a64]">
              {reservation.chemicals.map((chem) => (
                <li key={chem.chemicalId}>
                  {chem.name} × {chem.quantity} {chem.stockUnit}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-5 border-t border-[#eeeeea] pt-4">
          <h3 className="text-sm font-semibold text-[#343630]">
            Resource Allocations ({allocations.length})
          </h3>
          {allocationsLoading ? (
            <p className="mt-2 text-xs text-[#64665f]">Loading allocations…</p>
          ) : allocations.length === 0 ? (
            <p className="mt-2 text-xs text-[#64665f]">
              No resource schedule allocations recorded for this booking yet.
            </p>
          ) : (
            <ul className="mt-2.5 space-y-2.5">
              {allocations.map((alloc) => {
                const allocType = alloc.resourceType.toUpperCase();
                const isSpaceResource = ["STUDIO", "DARKROOM"].includes(
                  allocType,
                );
                const availableSlots = isSpaceResource
                  ? spaceSlots.filter(
                      (slot) =>
                        slot.status.toUpperCase() === "AVAILABLE" &&
                        slot.spaceType === allocType &&
                        slot.availabilityId !== alloc.availabilityId &&
                        slot.spaceId !== alloc.resourceId &&
                        slotCoversAllocation(slot, alloc),
                    )
                  : [];
                return (
                  <li
                    key={alloc.scheduleId}
                    className="rounded-md border border-[#e0e0da] bg-[#f8f8f5] p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="rounded bg-[#e5f0e8] px-1.5 py-0.5 font-semibold text-[#39724b]">
                          {alloc.resourceType}
                        </span>{" "}
                        <span className="font-semibold text-[#20221f]">
                          {alloc.resourceName}
                        </span>{" "}
                        <span className="text-[#686a64]">× {alloc.quantity}</span>
                      </div>
                      <span className="font-semibold text-[#343630]">
                        {statusLabel(alloc.status)}
                      </span>
                    </div>
                    <p className="mt-1 text-[#686a64]">
                      {formatUtcIsoWindowLocal(alloc.startAt, alloc.endAt)}
                    </p>
                    {(alloc.checkInAt || alloc.checkOutAt) && (
                      <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-[#39724b]">
                        {alloc.checkInAt && (
                          <span>
                            Check-in: {formatDisplayDateTime(alloc.checkInAt)}
                          </span>
                        )}
                        {alloc.checkOutAt && (
                          <span>
                            Check-out: {formatDisplayDateTime(alloc.checkOutAt)}
                          </span>
                        )}
                      </div>
                    )}
                    {isSpaceResource &&
                      reservation.status.toUpperCase() === "CONFIRMED" &&
                      availableSlots.length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <select
                            value={selectedSlotBySchedule[alloc.scheduleId] ?? ""}
                            onChange={(event) =>
                              onSelectSlot(alloc.scheduleId, event.target.value)
                            }
                            aria-label="Select availability slot to reallocate"
                            className="h-8 flex-1 rounded border border-[#d8d8d1] bg-white px-2 text-xs text-[#343630]">
                            <option value="">
                              Select another {allocType.toLowerCase()} covering
                              this time…
                            </option>
                            {availableSlots.map((slot) => (
                              <option
                                key={slot.availabilityId}
                                value={slot.availabilityId}>
                                {slot.spaceName} ·{" "}
                                {formatDisplayDate(slot.availableDate)},{" "}
                                {displayTime(slot.startTime)} -{" "}
                                {displayTime(slot.endTime)}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={
                              !selectedSlotBySchedule[alloc.scheduleId] ||
                              reallocatingId !== null ||
                              savingAction ||
                              actionNeedsRefresh
                            }
                            onClick={() => onReallocate(alloc.scheduleId)}
                            className="h-8 rounded bg-[#39724b] px-3 text-xs font-semibold text-white hover:bg-[#2f603e] disabled:opacity-50">
                            {reallocatingId === alloc.scheduleId
                              ? "Reallocating…"
                              : "Reallocate"}
                          </button>
                        </div>
                      )}
                    {(alloc.canCheckIn ||
                      alloc.canCheckOut ||
                      ["IN_PROGRESS", "COMPLETED"].includes(
                        reservation.status.toUpperCase(),
                      )) && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {alloc.canCheckIn && <button type="button" disabled={savingAction || reallocatingId !== null || actionNeedsRefresh} onClick={() => onSegmentAction("check-in", alloc.scheduleId)} className="rounded bg-[#39724b] px-3 py-1.5 font-semibold text-white hover:bg-[#2f603e] disabled:opacity-50">{res.checkIn}</button>}
                        {alloc.canCheckOut && <button type="button" disabled={savingAction || reallocatingId !== null || actionNeedsRefresh} onClick={() => onSegmentAction("check-out", alloc.scheduleId)} className="rounded bg-[#39724b] px-3 py-1.5 font-semibold text-white hover:bg-[#2f603e] disabled:opacity-50">{res.checkOut}</button>}
                        {["IN_PROGRESS", "COMPLETED"].includes(
                          reservation.status.toUpperCase(),
                        ) && (
                          <Link
                            href={`/provider/cases?tab=damage&bookingId=${encodeURIComponent(reservation.bookingId)}&scheduleId=${encodeURIComponent(alloc.scheduleId)}`}
                            onClick={onClose}
                            className="rounded border border-[#d8d8d1] bg-white px-2.5 py-1 font-semibold text-[#9c4339] hover:border-[#9c4339] hover:bg-[#fdf1ef]">
                            Report damage
                          </Link>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {actionMessage && (
          <p
            role="status"
            className="mt-4 rounded-md border border-[#c6dfcc] bg-[#eef7ef] px-3 py-2 text-sm text-[#39724b]">
            {actionMessage}
          </p>
        )}
        {cancellation && (
          <dl className="mt-3 space-y-1 text-sm text-[#343630]">
            <div className="flex justify-between gap-4">
              <dt>{res.refundStatus}</dt>
              <dd>{cancellation.refundStatus || "—"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>{res.refundAmount}</dt>
              <dd>{formatMoney(cancellation.refundAmount)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>{res.packageUseRestored}</dt>
              <dd>{cancellation.packageUseRestored ? res.yes : res.no}</dd>
            </div>
          </dl>
        )}
        {decisionError && (
          <p
            role="alert"
            className="mt-4 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-sm text-[#9c4339]">
            {decisionError}
          </p>
        )}

        <ModalActions className="mt-6 flex-wrap">
          <Link
            href={`/provider/cases?tab=disputes&bookingId=${encodeURIComponent(reservation.bookingId)}`}
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-md border border-[#d8d8d1] bg-white px-4 text-sm font-semibold text-[#343630] hover:bg-[#f8f8f5]">
            Open dispute
          </Link>
          {["AWAITING_DEPOSIT", "CONFIRMED"].includes(
            reservation.status.toUpperCase(),
          ) &&
            reservation.sessionStatus.toUpperCase() === "NOT_STARTED" && (
              <Button
                type="button"
                variant="dangerOutline"
                disabled={
                  savingAction || reallocatingId !== null || actionNeedsRefresh
                }
                onClick={onCancelBooking}>
                {res.cancelBooking}
              </Button>
            )}
          <Button
            type="button"
            variant="dark"
            disabled={savingAction}
            onClick={onClose}>
            Close
          </Button>
        </ModalActions>
      </section>
    </div>
  );
}
