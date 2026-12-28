"use client";

import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import axios from "axios";
import {
  AlertTriangle,
  Eye,
  ExternalLink,
  MessageSquareWarning,
  Plus,
  ShieldAlert,
  X,
} from "lucide-react";
import { PageHeader } from "@/shared/components/PageHeader";
import { Button, ModalActions } from "@/shared/components/Button";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import { formatDisplayDate, formatDisplayDateTime } from "@/shared/utils/scheduleTimezone";
import {
  createBookingDamageReport,
  createBookingDispute,
  listBookingDamageReports,
  listMyBookingDisputes,
  type BookingCaseDispute,
  type BookingDisputeCategory,
  type DamageReport,
  type DamageReportSeverity,
} from "@/features/booking-cases";
import {
  listProviderBookingAllocations,
  listProviderBookings,
  type ProviderBooking,
  type ProviderBookingAllocation,
} from "@/features/provider-reservation";

const fieldClass =
  "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

const SEVERITIES: { value: DamageReportSeverity; label: string; hint: string }[] = [
  { value: "MINOR", label: "Minor", hint: "Cosmetic wear, light scratch, minor chemical spill" },
  { value: "MODERATE", label: "Moderate", hint: "Calibration needed, replaceable part or tray damaged" },
  { value: "MAJOR", label: "Major", hint: "Shutter/lens/enlarger malfunction requiring lab repair" },
  { value: "CRITICAL", label: "Critical", hint: "Unusable equipment or severe studio/darkroom damage" },
];

const DISPUTE_CATEGORIES: { value: BookingDisputeCategory; label: string }[] = [
  { value: "DAMAGE", label: "Equipment / Space Damage" },
  { value: "EQUIPMENT", label: "Equipment Handover Issue" },
  { value: "BOOKING", label: "Booking / Overtime Dispute" },
  { value: "PAYMENT", label: "Payment / Deposit Issue" },
  { value: "SERVICE_QUALITY", label: "Service & Darkroom Policy" },
  { value: "REFUND", label: "Cancellation / Refund" },
  { value: "OTHER", label: "Other" },
];

function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string; title?: string } | undefined;
    return (
      data?.message ??
      data?.title ??
      (error.response ? "The request failed. Please check your inputs." : "Cannot reach the backend.")
    );
  }
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}

function formatMoney(value: number | null | undefined) {
  if (value == null) return "—";
  return `${value.toLocaleString("vi-VN")} VND`;
}

function statusBadgeTone(status: string) {
  const s = status.toUpperCase();
  if (s === "RESOLVED" || s === "CLOSED") return "bg-[#e5f0e8] text-[#39724b]";
  if (s === "REJECTED") return "bg-[#f5e4e1] text-[#a34d42]";
  if (s === "OPEN") return "bg-[#fdf1ef] text-[#a34d42]";
  return "bg-[#f8edd9] text-[#93651e]";
}

function severityBadgeTone(severity: string) {
  const s = severity.toUpperCase();
  if (s === "CRITICAL" || s === "MAJOR") return "bg-[#fdf1ef] text-[#a34d42]";
  if (s === "MODERATE") return "bg-[#f8edd9] text-[#93651e]";
  return "bg-[#eef2f6] text-[#455468]";
}

function ProviderCasesWorkspace() {
  const { messages } = useProviderLanguage();
  const rev = useApiRevalidationVersion();
  const searchParams = useSearchParams();

  const initialTab = searchParams.get("tab") === "disputes" ? "disputes" : "damage";
  const urlBookingId = searchParams.get("bookingId") ?? "";
  const urlScheduleId = searchParams.get("scheduleId") ?? "";

  const [activeTab, setActiveTab] = useState<"damage" | "disputes">(initialTab);
  const [damageStatusFilter, setDamageStatusFilter] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [damageReports, setDamageReports] = useState<DamageReport[]>([]);
  const [disputes, setDisputes] = useState<BookingCaseDispute[]>([]);
  const [bookings, setBookings] = useState<ProviderBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Inspect modals
  const [selectedDamage, setSelectedDamage] = useState<DamageReport | null>(null);
  const [selectedDispute, setSelectedDispute] = useState<BookingCaseDispute | null>(null);

  // Create Damage Report modal state
  const [damageModalOpen, setDamageModalOpen] = useState(
    () => Boolean(urlBookingId && initialTab === "damage"),
  );
  const [damageBookingId, setDamageBookingId] = useState(
    () => (initialTab === "damage" ? urlBookingId : ""),
  );
  const [allocations, setAllocations] = useState<ProviderBookingAllocation[]>([]);
  const [loadedAllocBookingId, setLoadedAllocBookingId] = useState("");
  const [scheduleId, setScheduleId] = useState(urlScheduleId);
  const [severity, setSeverity] = useState<DamageReportSeverity>("MODERATE");
  const [repairEstimate, setRepairEstimate] = useState("");
  const [conditionBefore, setConditionBefore] = useState("Checked out in clean, working condition");
  const [conditionAfter, setConditionAfter] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [damageDescription, setDamageDescription] = useState("");
  const [damageFormError, setDamageFormError] = useState("");
  const [submittingDamage, setSubmittingDamage] = useState(false);

  // Create Dispute modal state
  const [disputeModalOpen, setDisputeModalOpen] = useState(
    () => Boolean(urlBookingId && initialTab === "disputes"),
  );
  const [disputeOrderId, setDisputeOrderId] = useState(
    () => (initialTab === "disputes" ? urlBookingId : ""),
  );
  const [disputeCategory, setDisputeCategory] = useState<BookingDisputeCategory>("DAMAGE");
  const [disputeSubject, setDisputeSubject] = useState("");
  const [disputeDescription, setDisputeDescription] = useState("");
  const [disputeFormError, setDisputeFormError] = useState("");
  const [submittingDispute, setSubmittingDispute] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      listBookingDamageReports({
        status: damageStatusFilter || undefined,
        page: 1,
        pageSize: 50,
      }),
      listMyBookingDisputes({ page: 1, pageSize: 50 }),
      listProviderBookings({ page: 1, pageSize: 100 }),
    ])
      .then(([damageData, disputeData, bookingPage]) => {
        if (cancelled) return;
        setDamageReports(damageData);
        setDisputes(disputeData);
        setBookings(bookingPage.items ?? []);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [damageStatusFilter, reloadKey, rev]);

  const eligibleDamageBookings = useMemo(
    () =>
      bookings.filter((b) =>
        ["IN_PROGRESS", "COMPLETED"].includes(b.status.toUpperCase()),
      ),
    [bookings],
  );

  const bookingById = useMemo(() => {
    const map = new Map<string, ProviderBooking>();
    for (const b of bookings) map.set(b.bookingId, b);
    return map;
  }, [bookings]);

  // Load resource allocations when damageBookingId changes while modal is open
  useEffect(() => {
    if (!damageModalOpen || !damageBookingId) return;
    let cancelled = false;
    listProviderBookingAllocations(damageBookingId)
      .then((items) => {
        if (cancelled) return;
        setAllocations(items);
        setLoadedAllocBookingId(damageBookingId);
        setScheduleId((prev) => {
          if (prev && items.some((a) => a.scheduleId === prev)) return prev;
          return items[0]?.scheduleId ?? "";
        });
      })
      .catch(() => {
        if (!cancelled) {
          setAllocations([]);
          setLoadedAllocBookingId(damageBookingId);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [damageModalOpen, damageBookingId]);

  const visibleAllocations = damageBookingId && loadedAllocBookingId === damageBookingId ? allocations : [];
  const allocationsLoading = Boolean(damageModalOpen && damageBookingId && loadedAllocBookingId !== damageBookingId);

  function openNewDamageModal() {
    const firstBookingId = eligibleDamageBookings[0]?.bookingId ?? "";
    setDamageBookingId(firstBookingId);
    setScheduleId("");
    setSeverity("MODERATE");
    setRepairEstimate("");
    setConditionBefore("Checked out in clean, working condition");
    setConditionAfter("");
    setEvidenceUrl("");
    setDamageDescription("");
    setDamageFormError("");
    setDamageModalOpen(true);
  }

  function openNewDisputeModal() {
    const firstOrderId = bookings[0]?.bookingId ?? "";
    setDisputeOrderId(firstOrderId);
    setDisputeCategory("DAMAGE");
    setDisputeSubject("");
    setDisputeDescription("");
    setDisputeFormError("");
    setDisputeModalOpen(true);
  }

  async function handleCreateDamageSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedSchedule = scheduleId.trim();
    const trimmedDesc = damageDescription.trim();
    const trimmedBefore = conditionBefore.trim();
    const trimmedAfter = conditionAfter.trim();
    const trimmedEvidence = evidenceUrl.trim();

    if (!trimmedSchedule) {
      setDamageFormError("Please select an active or completed booking and its allocated resource.");
      return;
    }
    if (!trimmedDesc || trimmedDesc.length > 4000) {
      setDamageFormError("Damage description is required (max 4000 characters).");
      return;
    }
    if (trimmedBefore.length > 1000 || trimmedAfter.length > 1000 || trimmedEvidence.length > 1000) {
      setDamageFormError("Condition notes and evidence URL must each be at most 1000 characters.");
      return;
    }

    let parsedEstimate: number | null = null;
    if (repairEstimate.trim() !== "") {
      const num = Number(repairEstimate);
      if (!Number.isFinite(num) || num < 0) {
        setDamageFormError("Estimated repair cost must be 0 or greater.");
        return;
      }
      parsedEstimate = Math.round(num * 100) / 100;
    }

    setSubmittingDamage(true);
    setDamageFormError("");
    try {
      await createBookingDamageReport({
        scheduleId: trimmedSchedule,
        severity,
        description: trimmedDesc,
        conditionBefore: trimmedBefore || null,
        conditionAfter: trimmedAfter || null,
        evidenceUrl: trimmedEvidence || null,
        repairEstimate: parsedEstimate,
      });
      setDamageModalOpen(false);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setDamageFormError(errorMessage(err));
    } finally {
      setSubmittingDamage(false);
    }
  }

  async function handleCreateDisputeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedOrderId = disputeOrderId.trim();
    const trimmedSubject = disputeSubject.trim();
    const trimmedDesc = disputeDescription.trim();

    if (!trimmedOrderId) {
      setDisputeFormError("Please select a reservation to open a dispute against.");
      return;
    }
    if (!trimmedSubject || trimmedSubject.length > 255) {
      setDisputeFormError("Subject is required (max 255 characters).");
      return;
    }
    if (!trimmedDesc || trimmedDesc.length > 4000) {
      setDisputeFormError("Detailed description is required (max 4000 characters).");
      return;
    }

    setSubmittingDispute(true);
    setDisputeFormError("");
    try {
      await createBookingDispute({
        orderId: trimmedOrderId,
        shareRequestId: null,
        category: disputeCategory,
        subject: trimmedSubject,
        description: trimmedDesc,
      });
      setDisputeModalOpen(false);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setDisputeFormError(errorMessage(err));
    } finally {
      setSubmittingDispute(false);
    }
  }

  const openDamageCount = damageReports.filter(
    (r) => !["RESOLVED", "REJECTED"].includes(r.status.toUpperCase()),
  ).length;
  const openDisputeCount = disputes.filter(
    (d) => !["RESOLVED", "REJECTED", "CLOSED"].includes(d.status.toUpperCase()),
  ).length;

  return (
    <div className="mx-auto max-w-375">
      <PageHeader
        eyebrow={messages.common.providerWorkspace}
        title={messages.nav.cases}
        description="Report studio, darkroom, or analog gear damage before deposit settlement and track booking complaints."
      />

      <section className="mt-4 grid gap-3 sm:grid-cols-3">
        <article className="rounded-lg border border-[#e0e0da] bg-white p-4">
          <p className="text-sm text-[#686a64]">Open damage reports</p>
          <p className="mt-2 text-2xl font-semibold text-[#20221f]">{openDamageCount}</p>
          <p className="mt-1 text-xs text-[#6e7069]">
            {damageReports.length} total filed across sessions
          </p>
        </article>
        <article className="rounded-lg border border-[#e0e0da] bg-white p-4">
          <p className="text-sm text-[#686a64]">Active disputes</p>
          <p className="mt-2 text-2xl font-semibold text-[#20221f]">{openDisputeCount}</p>
          <p className="mt-1 text-xs text-[#6e7069]">
            {disputes.length} total complaints recorded
          </p>
        </article>
        <article className="rounded-lg border border-[#e0e0da] bg-white p-4">
          <p className="text-sm text-[#686a64]">Eligible bookings for inspection</p>
          <p className="mt-2 text-2xl font-semibold text-[#20221f]">
            {eligibleDamageBookings.length}
          </p>
          <p className="mt-1 text-xs text-[#6e7069]">
            In-progress or completed reservations
          </p>
        </article>
      </section>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-md border border-[#f0d3cf] bg-[#fdf1ef] px-4 py-3 text-sm text-[#7d372f]">
          {error}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Case management tabs"
          className="inline-flex rounded-lg border border-[#d8d8d1] bg-[#f8f8f5] p-1">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "damage"}
            onClick={() => setActiveTab("damage")}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === "damage"
                ? "bg-white text-[#20221f] shadow-sm"
                : "text-[#64665f] hover:text-[#20221f]"
            }`}>
            <ShieldAlert size={16} />
            Damage Reports ({damageReports.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "disputes"}
            onClick={() => setActiveTab("disputes")}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === "disputes"
                ? "bg-white text-[#20221f] shadow-sm"
                : "text-[#64665f] hover:text-[#20221f]"
            }`}>
            <MessageSquareWarning size={16} />
            Disputes &amp; Complaints ({disputes.length})
          </button>
        </div>

        {activeTab === "damage" ? (
          <Button type="button" variant="primary" onClick={openNewDamageModal}>
            <Plus size={16} />
            Report damage
          </Button>
        ) : (
          <Button type="button" variant="primary" onClick={openNewDisputeModal}>
            <Plus size={16} />
            Open dispute
          </Button>
        )}
      </div>

      {activeTab === "damage" ? (
        <section className="mt-4 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
          <div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#20221f]">
                Session &amp; Gear Damage Reports
              </h2>
              <p className="text-xs text-[#64665f]">
                Approved damage costs are automatically deducted from the photographer&apos;s security deposit during settlement.
              </p>
            </div>
            <select
              value={damageStatusFilter}
              onChange={(e) => {
                setLoading(true);
                setDamageStatusFilter(e.target.value);
              }}
              aria-label="Filter damage reports by status"
              className={`${fieldClass} sm:w-52`}>
              <option value="">All statuses</option>
              <option value="OPEN">OPEN</option>
              <option value="UNDER_REVIEW">UNDER_REVIEW</option>
              <option value="RESOLVED">RESOLVED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-220 border-collapse text-left">
              <thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                <tr>
                  <th className="px-5 py-3">Booking &amp; Description</th>
                  <th className="px-4 py-3">Severity</th>
                  <th className="px-4 py-3">Repair Estimate</th>
                  <th className="px-4 py-3">Approved Cost</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Reported</th>
                  <th className="px-5 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eeeeea] text-sm">
                {loading && (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-[#64665f]">
                      Loading damage reports…
                    </td>
                  </tr>
                )}
                {!loading &&
                  damageReports.map((report) => {
                    const booking = bookingById.get(report.orderId);
                    return (
                      <tr key={report.damageReportId} className="hover:bg-[#fcfcfa]">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#20221f]">
                            {booking
                              ? `${booking.spaceName} · ${booking.photographerName}`
                              : `Order ${report.orderId.slice(0, 8)}…`}
                          </p>
                          <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-[#64665f]">
                            {report.description}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${severityBadgeTone(report.severity)}`}>
                            {report.severity}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-[#343630]">
                          {formatMoney(report.repairEstimate)}
                        </td>
                        <td className="px-4 py-3.5 font-medium text-[#20221f]">
                          {formatMoney(report.finalCost)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusBadgeTone(report.status)}`}>
                            {report.status}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#64665f]">
                          {formatDisplayDateTime(report.reportedAt)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => setSelectedDamage(report)}>
                            <Eye size={14} />
                            Inspect
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                {!loading && damageReports.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-[#64665f]">
                      No damage reports filed yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="mt-4 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
          <div className="border-b border-[#e8e8e2] p-4">
            <h2 className="text-base font-semibold text-[#20221f]">
              Booking Disputes &amp; Escalations
            </h2>
            <p className="text-xs text-[#64665f]">
              Complaints involving your studio/darkroom reservations, overtime charges, or equipment returns.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-210 border-collapse text-left">
              <thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                <tr>
                  <th className="px-5 py-3">Subject &amp; Category</th>
                  <th className="px-4 py-3">Reservation</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Opened At</th>
                  <th className="px-5 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eeeeea] text-sm">
                {loading && (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-[#64665f]">
                      Loading disputes…
                    </td>
                  </tr>
                )}
                {!loading &&
                  disputes.map((item) => {
                    const booking = item.orderId ? bookingById.get(item.orderId) : undefined;
                    return (
                      <tr key={item.disputeId} className="hover:bg-[#fcfcfa]">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#20221f]">{item.subject}</p>
                          <p className="text-xs text-[#64665f]">{item.category}</p>
                        </td>
                        <td className="px-4 py-3.5 text-[#343630]">
                          {booking ? (
                            <>
                              <p className="font-medium">{booking.spaceName}</p>
                              <p className="text-xs text-[#64665f]">
                                {booking.photographerName} · {formatDisplayDate(booking.bookingDate)}
                              </p>
                            </>
                          ) : (
                            <span className="font-mono text-xs text-[#64665f]">
                              {item.orderId ?? item.shareRequestId ?? "—"}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusBadgeTone(item.status)}`}>
                            {item.status}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#64665f]">
                          {formatDisplayDateTime(item.openedAt)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => setSelectedDispute(item)}>
                            <Eye size={14} />
                            Inspect
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                {!loading && disputes.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-[#64665f]">
                      No disputes or complaints recorded.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Create Damage Report Modal */}
      {damageModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !submittingDamage) {
              setDamageModalOpen(false);
            }
          }}>
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-damage-title"
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-[#e0e0da] bg-white p-6 shadow-xl"
            onMouseDown={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="create-damage-title" className="text-lg font-semibold text-[#20221f]">
                  Report Session or Equipment Damage
                </h2>
                <p className="mt-1 text-xs text-[#64665f]">
                  Select an in-progress or completed reservation and the specific resource allocation affected.
                </p>
              </div>
              <button
                type="button"
                disabled={submittingDamage}
                onClick={() => setDamageModalOpen(false)}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]">
                <X size={18} />
              </button>
            </div>

            {eligibleDamageBookings.length === 0 && !urlScheduleId && (
              <div className="mt-4 flex items-start gap-2.5 rounded-md border border-[#f0dfc2] bg-[#fdf8ee] p-3 text-xs text-[#7d5818]">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <p>
                  Only reservations with status <strong>IN_PROGRESS</strong> or{" "}
                  <strong>COMPLETED</strong> (and unsettled security deposit) can have a damage report filed.
                </p>
              </div>
            )}

            <form onSubmit={handleCreateDamageSubmit} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
                  Reservation (IN_PROGRESS / COMPLETED)
                  <select
                    value={damageBookingId}
                    onChange={(e) => {
                      setDamageBookingId(e.target.value);
                      setScheduleId("");
                    }}
                    className={fieldClass}>
                    <option value="">Select reservation…</option>
                    {eligibleDamageBookings.map((b) => (
                      <option key={b.bookingId} value={b.bookingId}>
                        {b.spaceName} — {b.photographerName} ({formatDisplayDate(b.bookingDate)} · {b.status})
                      </option>
                    ))}
                    {damageBookingId &&
                      !eligibleDamageBookings.some((b) => b.bookingId === damageBookingId) && (
                        <option value={damageBookingId}>Booking {damageBookingId}</option>
                      )}
                  </select>
                </label>

                <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
                  Allocated Resource
                  <select
                    value={scheduleId}
                    onChange={(e) => setScheduleId(e.target.value)}
                    disabled={allocationsLoading}
                    className={fieldClass}>
                    <option value="">
                      {allocationsLoading
                        ? "Loading resources…"
                        : visibleAllocations.length === 0
                          ? "Select a reservation first…"
                          : "Choose resource…"}
                    </option>
                    {visibleAllocations.map((alloc) => (
                      <option key={alloc.scheduleId} value={alloc.scheduleId}>
                        [{alloc.resourceType}] {alloc.resourceName} × {alloc.quantity} ({alloc.status})
                      </option>
                    ))}
                    {scheduleId && !visibleAllocations.some((a) => a.scheduleId === scheduleId) && (
                      <option value={scheduleId}>Schedule {scheduleId}</option>
                    )}
                  </select>
                </label>
              </div>

              <div>
                <span className="block text-sm font-medium text-[#343630]">Severity</span>
                <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                  {SEVERITIES.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setSeverity(item.value)}
                      className={`rounded-md border p-2.5 text-left transition-colors ${
                        severity === item.value
                          ? "border-[#39724b] bg-[#eef7ef]"
                          : "border-[#d8d8d1] bg-white hover:bg-[#f8f8f5]"
                      }`}>
                      <p className="text-xs font-semibold text-[#20221f]">{item.label}</p>
                      <p className="mt-0.5 text-[11px] text-[#64665f]">{item.hint}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
                  Estimated Repair / Replacement Cost (VND)
                  <input
                    type="number"
                    min={0}
                    step="1000"
                    value={repairEstimate}
                    onChange={(e) => setRepairEstimate(e.target.value)}
                    placeholder="e.g. 500000"
                    className={fieldClass}
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
                  Photo / Video Evidence URL (Optional)
                  <input
                    type="url"
                    maxLength={1000}
                    value={evidenceUrl}
                    onChange={(e) => setEvidenceUrl(e.target.value)}
                    placeholder="https://..."
                    className={fieldClass}
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
                  Condition at Check-in
                  <input
                    maxLength={1000}
                    value={conditionBefore}
                    onChange={(e) => setConditionBefore(e.target.value)}
                    placeholder="e.g. Enlarger lens clean, shutter speeds verified"
                    className={fieldClass}
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
                  Condition at Check-out
                  <input
                    maxLength={1000}
                    value={conditionAfter}
                    onChange={(e) => setConditionAfter(e.target.value)}
                    placeholder="e.g. Scratch on condenser glass / fixer spilled on timer"
                    className={fieldClass}
                  />
                </label>
              </div>

              <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
                Detailed Damage Findings
                <textarea
                  rows={3}
                  required
                  maxLength={4000}
                  value={damageDescription}
                  onChange={(e) => setDamageDescription(e.target.value)}
                  placeholder="Describe what happened during the studio/darkroom session and what repair is needed…"
                  className="w-full rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm text-[#343630] outline-none focus:border-[#39724b]"
                />
              </label>

              {damageFormError && (
                <p role="alert" className="rounded-md bg-[#fdf1ef] px-3 py-2 text-xs text-[#7d372f]">
                  {damageFormError}
                </p>
              )}

              <ModalActions>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={submittingDamage}
                  onClick={() => setDamageModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={submittingDamage}>
                  {submittingDamage ? "Submitting…" : "Submit damage report"}
                </Button>
              </ModalActions>
            </form>
          </section>
        </div>
      )}

      {/* Create Dispute Modal */}
      {disputeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !submittingDispute) {
              setDisputeModalOpen(false);
            }
          }}>
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-dispute-title"
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-lg border border-[#e0e0da] bg-white p-6 shadow-xl"
            onMouseDown={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="create-dispute-title" className="text-lg font-semibold text-[#20221f]">
                  Open Booking Dispute / Complaint
                </h2>
                <p className="mt-1 text-xs text-[#64665f]">
                  Escalate an unresolved booking, equipment handover, or studio policy violation to platform admins.
                </p>
              </div>
              <button
                type="button"
                disabled={submittingDispute}
                onClick={() => setDisputeModalOpen(false)}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateDisputeSubmit} className="mt-4 space-y-4">
              <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
                Reservation
                <select
                  value={disputeOrderId}
                  onChange={(e) => setDisputeOrderId(e.target.value)}
                  className={fieldClass}>
                  <option value="">Select reservation…</option>
                  {bookings.map((b) => (
                    <option key={b.bookingId} value={b.bookingId}>
                      {b.spaceName} — {b.photographerName} ({formatDisplayDate(b.bookingDate)} · {b.status})
                    </option>
                  ))}
                  {disputeOrderId && !bookings.some((b) => b.bookingId === disputeOrderId) && (
                    <option value={disputeOrderId}>Booking {disputeOrderId}</option>
                  )}
                </select>
              </label>

              <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
                Category
                <select
                  value={disputeCategory}
                  onChange={(e) => setDisputeCategory(e.target.value as BookingDisputeCategory)}
                  className={fieldClass}>
                  {DISPUTE_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
                Subject
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "Late darkroom checkout & uncleaned chemical trays",
                    "Damaged medium-format camera accessory on return",
                    "Unapproved extra guests / commercial shoot violation",
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDisputeSubject(preset)}
                      className="rounded-full border border-[#d8d8d1] bg-[#f8f8f5] px-2.5 py-1 text-[11px] font-medium text-[#454741] hover:border-[#39724b] hover:text-[#39724b]">
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  required
                  maxLength={255}
                  value={disputeSubject}
                  onChange={(e) => setDisputeSubject(e.target.value)}
                  placeholder="Concise summary of the complaint…"
                  className={fieldClass}
                />
              </label>

              <label className="grid gap-1.5 text-sm font-medium text-[#343630]">
                Description &amp; Context
                <textarea
                  rows={4}
                  required
                  maxLength={4000}
                  value={disputeDescription}
                  onChange={(e) => setDisputeDescription(e.target.value)}
                  placeholder="Provide timeline, check-in/out observations, and requested resolution…"
                  className="w-full rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm text-[#343630] outline-none focus:border-[#39724b]"
                />
              </label>

              {disputeFormError && (
                <p role="alert" className="rounded-md bg-[#fdf1ef] px-3 py-2 text-xs text-[#7d372f]">
                  {disputeFormError}
                </p>
              )}

              <ModalActions>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={submittingDispute}
                  onClick={() => setDisputeModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={submittingDispute}>
                  {submittingDispute ? "Opening…" : "Submit dispute"}
                </Button>
              </ModalActions>
            </form>
          </section>
        </div>
      )}

      {/* Inspect Damage Report Modal */}
      {selectedDamage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4"
          onClick={() => setSelectedDamage(null)}>
          <section
            role="dialog"
            aria-modal="true"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg border border-[#e0e0da] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.1em] text-[#64665f]">
                  {selectedDamage.severity} · {selectedDamage.status}
                </p>
                <h2 className="mt-1 text-lg font-semibold text-[#20221f]">
                  Damage Report Details
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDamage(null)}
                aria-label="Close details"
                className="flex h-8 w-8 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]">
                <X size={18} />
              </button>
            </div>

            <p className="mt-4 rounded-md bg-[#f8f8f5] p-3 text-sm text-[#343630]">
              {selectedDamage.description}
            </p>

            <dl className="mt-4 divide-y divide-[#eeeeea] text-sm">
              {[
                ["Order ID", selectedDamage.orderId],
                ["Schedule ID", selectedDamage.scheduleId],
                ["Condition before", selectedDamage.conditionBefore || "—"],
                ["Condition after", selectedDamage.conditionAfter || "—"],
                ["Repair estimate", formatMoney(selectedDamage.repairEstimate)],
                ["Approved final cost", formatMoney(selectedDamage.finalCost)],
                ["Reported at", formatDisplayDateTime(selectedDamage.reportedAt)],
                ...(selectedDamage.resolvedAt
                  ? [["Resolved at", formatDisplayDateTime(selectedDamage.resolvedAt)]]
                  : []),
                ...(selectedDamage.resolutionNote
                  ? [["Admin resolution note", selectedDamage.resolutionNote]]
                  : []),
              ].map(([label, val]) => (
                <div key={label} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-[#64665f]">{label}</dt>
                  <dd className="max-w-[65%] break-all text-right font-medium text-[#20221f]">
                    {val}
                  </dd>
                </div>
              ))}
            </dl>

            {selectedDamage.evidenceUrl && (
              <a
                href={selectedDamage.evidenceUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#39724b] hover:underline">
                View uploaded evidence <ExternalLink size={14} />
              </a>
            )}

            <ModalActions className="mt-6">
              <Button type="button" variant="dark" onClick={() => setSelectedDamage(null)}>
                Close
              </Button>
            </ModalActions>
          </section>
        </div>
      )}

      {/* Inspect Dispute Modal */}
      {selectedDispute && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4"
          onClick={() => setSelectedDispute(null)}>
          <section
            role="dialog"
            aria-modal="true"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg border border-[#e0e0da] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#64665f]">
                  {selectedDispute.category} · {selectedDispute.status}
                </p>
                <h2 className="mt-1 text-lg font-semibold text-[#20221f]">
                  {selectedDispute.subject}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDispute(null)}
                aria-label="Close details"
                className="flex h-8 w-8 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]">
                <X size={18} />
              </button>
            </div>

            <p className="mt-4 rounded-md bg-[#f8f8f5] p-3 text-sm text-[#343630]">
              {selectedDispute.description}
            </p>

            <dl className="mt-4 divide-y divide-[#eeeeea] text-sm">
              {[
                ["Dispute ID", selectedDispute.disputeId],
                ["Order ID", selectedDispute.orderId || "—"],
                ["Status", selectedDispute.status],
                ["Opened at", formatDisplayDateTime(selectedDispute.openedAt)],
                ...(selectedDispute.resolvedAt
                  ? [["Resolved at", formatDisplayDateTime(selectedDispute.resolvedAt)]]
                  : []),
                ...(selectedDispute.resolutionNote
                  ? [["Admin resolution", selectedDispute.resolutionNote]]
                  : []),
              ].map(([label, val]) => (
                <div key={label} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-[#64665f]">{label}</dt>
                  <dd className="max-w-[65%] break-all text-right font-medium text-[#20221f]">
                    {val}
                  </dd>
                </div>
              ))}
            </dl>

            <ModalActions className="mt-6">
              <Button type="button" variant="dark" onClick={() => setSelectedDispute(null)}>
                Close
              </Button>
            </ModalActions>
          </section>
        </div>
      )}
    </div>
  );
}

export default function ProviderCasesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-375 py-10 text-sm text-[#64665f]">
          Loading complaints &amp; damage workspace…
        </div>
      }>
      <ProviderCasesWorkspace />
    </Suspense>
  );
}
