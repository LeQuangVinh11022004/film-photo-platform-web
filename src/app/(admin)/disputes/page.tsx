"use client";

import { useEffect, useState, type FormEvent } from "react";
import axios from "axios";
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Eye,
  MessageSquareWarning,
  Scale,
  ShieldAlert,
  X,
} from "lucide-react";
import { AdminPagination } from "@/shared/components/AdminPagination";
import { Button, ModalActions } from "@/shared/components/Button";
import { PageHeader } from "@/shared/components/PageHeader";
import { useAdminLanguage } from "@/shared/providers/AdminLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import { formatDisplayDate, formatDisplayDateTime } from "@/shared/utils/scheduleTimezone";
import type { PagedResponse } from "@/types";
import { listAdminUsers } from "@/features/admin-user/api";
import type { AdminUser } from "@/features/admin-user/types";
import { listAdminBookings } from "@/features/admin-booking/api";
import type { AdminBooking } from "@/features/admin-booking/types";
import {
  assignAdminDispute,
  getAdminDisputeById,
  listAdminDisputes,
  updateAdminDisputeStatus,
} from "@/features/admin-platform/api";
import type { AdminDispute, AdminDisputeStatus } from "@/features/admin-platform/types";
import {
  confirmAdminDamageSettlementRefund,
  getAdminOrderDamageSettlement,
  listAdminBookingCaseDisputes,
  listAdminBookingDamageReports,
  recordAdminDamageSettlementPayment,
  resolveAdminBookingCaseDispute,
  resolveAdminBookingDamageReport,
  settleAdminOrderDamage,
  type BookingDisputeResolutionStatus,
  type DamageReport,
  type DamageReportResolutionStatus,
  type DamageSettlement,
} from "@/features/booking-cases";

const pageSize = 10;
const fieldClass =
  "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

const DISPUTE_STATUSES: AdminDisputeStatus[] = [
  "OPEN",
  "UNDER_REVIEW",
  "WAITING_FOR_PARTY",
  "RESOLVED",
  "REJECTED",
  "CLOSED",
];
const CASE_RESOLUTION_STATUSES = new Set<BookingDisputeResolutionStatus>([
  "UNDER_REVIEW",
  "WAITING_FOR_PARTY",
  "RESOLVED",
  "REJECTED",
  "CLOSED",
]);
const TERMINAL_STATUSES = new Set<string>(["RESOLVED", "REJECTED", "CLOSED"]);

const DAMAGE_RESOLUTION_STATUSES: DamageReportResolutionStatus[] = [
  "UNDER_REVIEW",
  "RESOLVED",
  "REJECTED",
];

function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string; title?: string } | undefined;
    return (
      data?.message ??
      data?.title ??
      (error.response ? "Request failed." : "Cannot reach the backend.")
    );
  }
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}

function formatMoney(value: number | null | undefined) {
  if (value == null) return "—";
  return `${value.toLocaleString("vi-VN")} VND`;
}

function statusTone(status: string) {
  const s = status.toUpperCase();
  if (s === "RESOLVED" || s === "CLOSED" || s === "SUCCESS") return "bg-[#e5f0e8] text-[#39724b]";
  if (s === "REJECTED" || s === "FAILED") return "bg-[#f5e4e1] text-[#a34d42]";
  if (s === "OPEN") return "bg-[#fdf1ef] text-[#a34d42]";
  return "bg-[#f8edd9] text-[#93651e]";
}

function severityTone(severity: string) {
  const s = severity.toUpperCase();
  if (s === "CRITICAL" || s === "MAJOR") return "bg-[#fdf1ef] text-[#a34d42]";
  if (s === "MODERATE") return "bg-[#f8edd9] text-[#93651e]";
  return "bg-[#eef2f6] text-[#455468]";
}

export default function AdminDisputesPage() {
  const { messages } = useAdminLanguage();
  const rev = useApiRevalidationVersion();

  const [activeTab, setActiveTab] = useState<"disputes" | "damage" | "settlement">("disputes");

  // --- Tab 1: Disputes ---
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [result, setResult] = useState<PagedResponse<AdminDispute> | null>(null);
  const [openCaseDisputesCount, setOpenCaseDisputesCount] = useState(0);
  const [admins, setAdmins] = useState<AdminUser[]>([]);

  const [selected, setSelected] = useState<AdminDispute | null>(null);
  const [assignAdminId, setAssignAdminId] = useState("");
  const [nextStatus, setNextStatus] = useState<AdminDisputeStatus>("UNDER_REVIEW");
  const [resolutionNote, setResolutionNote] = useState("");
  const [modalError, setModalError] = useState("");
  const [saving, setSaving] = useState(false);

  // --- Tab 2: Damage Reports ---
  const [damageStatusFilter, setDamageStatusFilter] = useState("");
  const [damageReports, setDamageReports] = useState<DamageReport[]>([]);
  const [damageLoading, setDamageLoading] = useState(true);
  const [damageError, setDamageError] = useState("");
  const [damageReloadKey, setDamageReloadKey] = useState(0);

  const [selectedDamage, setSelectedDamage] = useState<DamageReport | null>(null);
  const [damageNextStatus, setDamageNextStatus] =
    useState<DamageReportResolutionStatus>("RESOLVED");
  const [damageFinalCost, setDamageFinalCost] = useState("");
  const [damageResolutionNote, setDamageResolutionNote] = useState("");
  const [damageModalError, setDamageModalError] = useState("");
  const [savingDamage, setSavingDamage] = useState(false);

  // --- Tab 3: Deposit & Damage Settlement ---
  const [completedBookings, setCompletedBookings] = useState<AdminBooking[]>([]);
  const [settlementOrderId, setSettlementOrderId] = useState("");
  const [settlement, setSettlement] = useState<DamageSettlement | null>(null);
  const [settlementLoading, setSettlementLoading] = useState(false);
  const [settlementNotSettledHint, setSettlementNotSettledHint] = useState("");
  const [settlementError, setSettlementError] = useState("");
  const [settlementSuccess, setSettlementSuccess] = useState("");
  const [settlingAction, setSettlingAction] = useState(false);

  const [refundReference, setRefundReference] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");

  // Load Disputes + Case Disputes summary
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      listAdminDisputes({
        status: statusFilter || undefined,
        category: categoryFilter.trim() || undefined,
        page,
        pageSize,
      }),
      listAdminBookingCaseDisputes({ status: "OPEN", page: 1, pageSize: 50 }).catch(() => []),
    ])
      .then(([data, openCases]) => {
        if (!cancelled) {
          setResult(data);
          setOpenCaseDisputesCount(openCases.length);
          setError("");
        }
      })
      .catch((e) => {
        if (!cancelled) setError(errorMessage(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [statusFilter, categoryFilter, page, rev]);

  // Load Damage Reports
  useEffect(() => {
    let cancelled = false;
    listAdminBookingDamageReports({
      status: damageStatusFilter || undefined,
      page: 1,
      pageSize: 50,
    })
      .then((items) => {
        if (!cancelled) {
          setDamageReports(items);
          setDamageError("");
        }
      })
      .catch((e) => {
        if (!cancelled) setDamageError(errorMessage(e));
      })
      .finally(() => {
        if (!cancelled) setDamageLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [damageStatusFilter, damageReloadKey, rev]);

  // Load Active Admins & Completed Bookings for Settlement picker
  useEffect(() => {
    listAdminUsers({ role: "ADMIN", status: "ACTIVE", page: 1, pageSize: 50 })
      .then((data) => setAdmins(data.items))
      .catch(() => {});

    listAdminBookings({ status: "COMPLETED", page: 1, pageSize: 50 })
      .then((data) => {
        setCompletedBookings(data.items);
        setSettlementOrderId((prev) => prev || data.items[0]?.bookingId || "");
      })
      .catch(() => {});
  }, [rev]);

  async function inspectOrderSettlement(orderId: string) {
    const trimmed = orderId.trim();
    if (!trimmed) {
      setSettlement(null);
      setSettlementNotSettledHint("");
      return;
    }
    setSettlementLoading(true);
    setSettlementError("");
    setSettlementSuccess("");
    setSettlementNotSettledHint("");
    try {
      const data = await getAdminOrderDamageSettlement(trimmed);
      setSettlement(data);
      setPaymentAmount(data.outstandingAmount > 0 ? String(data.outstandingAmount) : "");
    } catch (e) {
      setSettlement(null);
      if (axios.isAxiosError(e) && (e.response?.status === 404 || e.response?.status === 409)) {
        setSettlementNotSettledHint(errorMessage(e));
      } else {
        setSettlementError(errorMessage(e));
      }
    } finally {
      setSettlementLoading(false);
    }
  }

  function jumpToSettlement(orderId: string) {
    setSelected(null);
    setSelectedDamage(null);
    setSettlementOrderId(orderId);
    setActiveTab("settlement");
    void inspectOrderSettlement(orderId);
  }

  async function openDispute(item: AdminDispute) {
    setSelected(item);
    setAssignAdminId(item.assignedAdminUserId ?? "");
    const initialNext =
      item.status === "OPEN"
        ? "UNDER_REVIEW"
        : ((DISPUTE_STATUSES.includes(item.status as AdminDisputeStatus)
            ? item.status
            : "UNDER_REVIEW") as AdminDisputeStatus);
    setNextStatus(initialNext);
    setResolutionNote(item.resolutionNote ?? "");
    setModalError("");
    try {
      const latest = await getAdminDisputeById(item.disputeId);
      setSelected(latest);
      setAssignAdminId(latest.assignedAdminUserId ?? "");
      setNextStatus(
        latest.status === "OPEN"
          ? "UNDER_REVIEW"
          : ((DISPUTE_STATUSES.includes(latest.status as AdminDisputeStatus)
              ? latest.status
              : "UNDER_REVIEW") as AdminDisputeStatus),
      );
      setResolutionNote(latest.resolutionNote ?? "");
    } catch (e) {
      setModalError(errorMessage(e));
    }
  }

  async function handleAssign() {
    if (!selected) return;
    setSaving(true);
    setModalError("");
    try {
      const updated = await assignAdminDispute(selected.disputeId, assignAdminId || null);
      setSelected(updated);
      setResult((cur) =>
        cur
          ? {
              ...cur,
              items: cur.items.map((r) => (r.disputeId === updated.disputeId ? updated : r)),
            }
          : cur,
      );
    } catch (e) {
      setModalError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const trimmedNote = resolutionNote.trim();
    const currentIsTerminal = TERMINAL_STATUSES.has(selected.status.toUpperCase());
    const useBookingCaseEndpoint =
      !currentIsTerminal &&
      CASE_RESOLUTION_STATUSES.has(nextStatus as BookingDisputeResolutionStatus);

    if ((useBookingCaseEndpoint || TERMINAL_STATUSES.has(nextStatus)) && !trimmedNote) {
      setModalError("Resolution note is required when updating or resolving a case.");
      return;
    }
    if (trimmedNote.length > 2000) {
      setModalError("Resolution note must be at most 2000 characters.");
      return;
    }
    setSaving(true);
    setModalError("");
    try {
      let updated: AdminDispute;
      if (useBookingCaseEndpoint) {
        await resolveAdminBookingCaseDispute(selected.disputeId, {
          status: nextStatus as BookingDisputeResolutionStatus,
          resolutionNote: trimmedNote,
        });
        updated = await getAdminDisputeById(selected.disputeId);
      } else {
        updated = await updateAdminDisputeStatus(
          selected.disputeId,
          nextStatus,
          trimmedNote || null,
        );
      }
      setSelected(updated);
      setResult((cur) =>
        cur
          ? {
              ...cur,
              items: cur.items.map((r) => (r.disputeId === updated.disputeId ? updated : r)),
            }
          : cur,
      );
    } catch (e) {
      setModalError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  function openDamageReport(report: DamageReport) {
    setSelectedDamage(report);
    const current = report.status.toUpperCase();
    setDamageNextStatus(
      current === "REJECTED" ? "REJECTED" : current === "UNDER_REVIEW" ? "UNDER_REVIEW" : "RESOLVED",
    );
    setDamageFinalCost(
      report.finalCost != null
        ? String(report.finalCost)
        : report.repairEstimate != null
          ? String(report.repairEstimate)
          : "0",
    );
    setDamageResolutionNote(report.resolutionNote ?? "");
    setDamageModalError("");
  }

  async function handleResolveDamageSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedDamage) return;

    const trimmedNote = damageResolutionNote.trim();
    if (!trimmedNote || trimmedNote.length > 1000) {
      setDamageModalError("Resolution note is required (max 1000 characters).");
      return;
    }

    let parsedFinalCost: number | null = null;
    if (damageNextStatus === "RESOLVED") {
      if (damageFinalCost.trim() === "") {
        setDamageModalError("Approved final cost is required when resolving a damage report.");
        return;
      }
      const num = Number(damageFinalCost);
      if (!Number.isFinite(num) || num < 0) {
        setDamageModalError("Approved final cost must be 0 or greater.");
        return;
      }
      parsedFinalCost = Math.round(num * 100) / 100;
    }

    setSavingDamage(true);
    setDamageModalError("");
    try {
      const updated = await resolveAdminBookingDamageReport(selectedDamage.damageReportId, {
        status: damageNextStatus,
        finalCost: damageNextStatus === "RESOLVED" ? parsedFinalCost : null,
        resolutionNote: trimmedNote,
      });
      setSelectedDamage(updated);
      setDamageReports((prev) =>
        prev.map((r) => (r.damageReportId === updated.damageReportId ? updated : r)),
      );
      setDamageReloadKey((k) => k + 1);
    } catch (e) {
      setDamageModalError(errorMessage(e));
    } finally {
      setSavingDamage(false);
    }
  }

  async function handleRunSettlement() {
    const trimmed = settlementOrderId.trim();
    if (!trimmed) return;
    setSettlingAction(true);
    setSettlementError("");
    setSettlementSuccess("");
    try {
      const data = await settleAdminOrderDamage(trimmed);
      setSettlement(data);
      setSettlementNotSettledHint("");
      setPaymentAmount(data.outstandingAmount > 0 ? String(data.outstandingAmount) : "");
      setSettlementSuccess("Deposit & damage settlement calculated and recorded.");
    } catch (e) {
      setSettlementError(errorMessage(e));
    } finally {
      setSettlingAction(false);
    }
  }

  async function handleConfirmRefund(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedRef = refundReference.trim();
    if (!settlement || !trimmedRef || trimmedRef.length > 100) {
      setSettlementError("Bank / gateway refund reference is required (max 100 characters).");
      return;
    }
    setSettlingAction(true);
    setSettlementError("");
    setSettlementSuccess("");
    try {
      const updated = await confirmAdminDamageSettlementRefund(settlement.orderId, {
        reference: trimmedRef,
      });
      setSettlement(updated);
      setRefundReference("");
      setSettlementSuccess("Deposit refund marked as confirmed.");
    } catch (e) {
      setSettlementError(errorMessage(e));
    } finally {
      setSettlingAction(false);
    }
  }

  async function handleRecordManualPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedRef = paymentReference.trim();
    const numAmount = Number(paymentAmount);
    if (!settlement) return;
    if (!trimmedRef || trimmedRef.length > 100) {
      setSettlementError("Payment reference is required (max 100 characters).");
      return;
    }
    if (
      !Number.isFinite(numAmount) ||
      numAmount <= 0 ||
      numAmount > settlement.outstandingAmount
    ) {
      setSettlementError(
        `Payment amount must be between 1 and ${formatMoney(settlement.outstandingAmount)}.`,
      );
      return;
    }
    setSettlingAction(true);
    setSettlementError("");
    setSettlementSuccess("");
    try {
      const updated = await recordAdminDamageSettlementPayment(settlement.orderId, {
        reference: trimmedRef,
        amount: Math.round(numAmount * 100) / 100,
      });
      setSettlement(updated);
      setPaymentReference("");
      setPaymentAmount(updated.outstandingAmount > 0 ? String(updated.outstandingAmount) : "");
      setSettlementSuccess("Additional damage payment recorded.");
    } catch (e) {
      setSettlementError(errorMessage(e));
    } finally {
      setSettlingAction(false);
    }
  }

  const openDamageCount = damageReports.filter(
    (r) => !["RESOLVED", "REJECTED"].includes(r.status.toUpperCase()),
  ).length;

  return (
    <div className="mx-auto max-w-375">
      <PageHeader
        eyebrow={messages.common.adminWorkspace}
        title={messages.nav.disputes}
        description="Review booking complaints, adjudicate studio & darkroom damage reports, and settle security deposits."
      />

      <div
        role="tablist"
        aria-label="Admin case management tabs"
        className="mt-4 inline-flex flex-wrap rounded-lg border border-[#d8d8d1] bg-[#f8f8f5] p-1">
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
          Disputes ({result?.totalItems ?? openCaseDisputesCount})
        </button>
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
          Damage Reports ({damageReports.length}
          {openDamageCount > 0 ? ` · ${openDamageCount} pending` : ""})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "settlement"}
          onClick={() => {
            setActiveTab("settlement");
            if (settlementOrderId.trim()) {
              void inspectOrderSettlement(settlementOrderId);
            }
          }}
          className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === "settlement"
              ? "bg-white text-[#20221f] shadow-sm"
              : "text-[#64665f] hover:text-[#20221f]"
          }`}>
          <Scale size={16} />
          Deposit &amp; Damage Settlement
        </button>
      </div>

      {/* TAB 1: DISPUTES */}
      {activeTab === "disputes" && (
        <>
          {error && (
            <p
              role="alert"
              className="mt-4 rounded-md border border-[#f0d3cf] bg-[#fdf1ef] px-4 py-3 text-sm text-[#7d372f]">
              {error}
            </p>
          )}

          <section className="mt-4 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
            <div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm font-semibold text-[#20221f]">
                {result?.totalItems ?? 0} disputes
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  value={categoryFilter}
                  onChange={(e) => {
                    setLoading(true);
                    setCategoryFilter(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Filter by category…"
                  className={fieldClass}
                />
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setLoading(true);
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className={fieldClass}>
                  <option value="">All statuses</option>
                  {DISPUTE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-220 border-collapse text-left">
                <thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                  <tr>
                    <th className="px-5 py-3">Subject &amp; Category</th>
                    <th className="px-4 py-3">Opened By</th>
                    <th className="px-4 py-3">Assigned Admin</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eeeeea] text-sm">
                  {loading && (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-[#64665f]">
                        Loading…
                      </td>
                    </tr>
                  )}
                  {!loading &&
                    (result?.items ?? []).map((item) => (
                      <tr key={item.disputeId} className="hover:bg-[#fcfcfa]">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#20221f]">{item.subject}</p>
                          <p className="text-xs text-[#64665f]">{item.category}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="text-[#343630]">{item.openedByName}</p>
                          {item.againstUserName && (
                            <p className="text-xs text-[#64665f]">vs {item.againstUserName}</p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-[#4c4e48]">
                          {item.assignedAdminName || "Unassigned"}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone(item.status)}`}>
                            {item.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => void openDispute(item)}>
                            <Eye size={14} />
                            Inspect
                          </Button>
                        </td>
                      </tr>
                    ))}
                  {!loading && (result?.items.length ?? 0) === 0 && (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-[#64665f]">
                        No disputes found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <AdminPagination
              page={page}
              pageSize={pageSize}
              total={result?.totalItems ?? 0}
              onPageChange={(nextPage) => {
                setLoading(true);
                setPage(nextPage);
              }}
              messages={messages.common}
            />
          </section>
        </>
      )}

      {/* TAB 2: DAMAGE REPORTS */}
      {activeTab === "damage" && (
        <>
          {damageError && (
            <p
              role="alert"
              className="mt-4 rounded-md border border-[#f0d3cf] bg-[#fdf1ef] px-4 py-3 text-sm text-[#7d372f]">
              {damageError}
            </p>
          )}

          <section className="mt-4 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
            <div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-[#20221f]">
                  {damageReports.length} damage reports
                </p>
                <p className="text-xs text-[#64665f]">
                  Resolve or reject all damage reports on an order before running deposit settlement.
                </p>
              </div>
              <select
                value={damageStatusFilter}
                onChange={(e) => {
                  setDamageLoading(true);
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
              <table className="w-full min-w-230 border-collapse text-left">
                <thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                  <tr>
                    <th className="px-5 py-3">Order &amp; Description</th>
                    <th className="px-4 py-3">Severity</th>
                    <th className="px-4 py-3">Provider Estimate</th>
                    <th className="px-4 py-3">Final Cost</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Reported At</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eeeeea] text-sm">
                  {damageLoading && (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-[#64665f]">
                        Loading damage reports…
                      </td>
                    </tr>
                  )}
                  {!damageLoading &&
                    damageReports.map((report) => (
                      <tr key={report.damageReportId} className="hover:bg-[#fcfcfa]">
                        <td className="px-5 py-3.5">
                          <p className="font-mono text-xs font-semibold text-[#20221f]">
                            Order {report.orderId}
                          </p>
                          <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-[#64665f]">
                            {report.description}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${severityTone(report.severity)}`}>
                            {report.severity}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-[#343630]">
                          {formatMoney(report.repairEstimate)}
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-[#20221f]">
                          {formatMoney(report.finalCost)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone(report.status)}`}>
                            {report.status}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#64665f]">
                          {formatDisplayDateTime(report.reportedAt)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => openDamageReport(report)}>
                              <Eye size={14} />
                              Adjudicate
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => jumpToSettlement(report.orderId)}>
                              Settlement
                              <ArrowRight size={13} />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  {!damageLoading && damageReports.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-[#64665f]">
                        No damage reports found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* TAB 3: DEPOSIT & DAMAGE SETTLEMENT */}
      {activeTab === "settlement" && (
        <section className="mt-4 rounded-lg border border-[#e0e0da] bg-white p-5">
          <div className="border-b border-[#eeeeea] pb-4">
            <h2 className="text-base font-semibold text-[#20221f]">
              Order Deposit &amp; Damage Settlement
            </h2>
            <p className="mt-1 text-xs text-[#64665f]">
              Select a completed booking (all disputes and damage reports on the order must be resolved first) to apply approved damage deductions, refund remaining deposit, or record extra compensation.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                Completed Reservations
                <select
                  value={
                    completedBookings.some((b) => b.bookingId === settlementOrderId)
                      ? settlementOrderId
                      : ""
                  }
                  onChange={(e) => {
                    const id = e.target.value;
                    setSettlementOrderId(id);
                    if (id) void inspectOrderSettlement(id);
                  }}
                  className={`${fieldClass} font-normal normal-case`}>
                  <option value="">Choose completed booking…</option>
                  {completedBookings.map((b) => (
                    <option key={b.bookingId} value={b.bookingId}>
                      {b.spaceName} — {b.photographerName} ({formatDisplayDate(b.bookingDate)})
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                Order / Booking ID
                <input
                  value={settlementOrderId}
                  onChange={(e) => setSettlementOrderId(e.target.value)}
                  placeholder="Paste booking order UUID…"
                  className={`${fieldClass} font-mono font-normal normal-case`}
                />
              </label>

              <div className="flex items-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!settlementOrderId.trim() || settlementLoading || settlingAction}
                  onClick={() => void inspectOrderSettlement(settlementOrderId)}>
                  {settlementLoading ? "Checking…" : "Load settlement"}
                </Button>
                {!settlement && (
                  <Button
                    type="button"
                    variant="primary"
                    disabled={!settlementOrderId.trim() || settlementLoading || settlingAction}
                    onClick={() => void handleRunSettlement()}>
                    {settlingAction ? "Settling…" : "Settle deposit"}
                  </Button>
                )}
              </div>
            </div>
          </div>

          {settlementError && (
            <p
              role="alert"
              className="mt-4 rounded-md border border-[#f0d3cf] bg-[#fdf1ef] px-4 py-3 text-sm text-[#7d372f]">
              {settlementError}
            </p>
          )}

          {settlementSuccess && (
            <p
              role="status"
              className="mt-4 flex items-center gap-2 rounded-md border border-[#c6dfcc] bg-[#eef7ef] px-4 py-3 text-sm text-[#39724b]">
              <CheckCircle2 size={16} />
              {settlementSuccess}
            </p>
          )}

          {settlementNotSettledHint && !settlement && (
            <div className="mt-4 flex flex-col justify-between gap-3 rounded-lg border border-[#e8e8e2] bg-[#f8f8f5] p-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-semibold text-[#20221f]">
                  Settlement status for order {settlementOrderId}
                </p>
                <p className="mt-0.5 text-xs text-[#64665f]">{settlementNotSettledHint}</p>
              </div>
              <Button
                type="button"
                variant="primary"
                disabled={settlingAction}
                onClick={() => void handleRunSettlement()}>
                {settlingAction ? "Settling…" : "Run Deposit Settlement Now"}
              </Button>
            </div>
          )}

          {settlement && (
            <div className="mt-5 space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {[
                  ["Deposit Paid", formatMoney(settlement.depositAmount)],
                  ["Approved Damage Cost", formatMoney(settlement.finalDamageCost)],
                  ["Applied From Deposit", formatMoney(settlement.appliedFromDeposit)],
                  ["Refund To Photographer", formatMoney(settlement.refundAmount)],
                  ["Outstanding Balance", formatMoney(settlement.outstandingAmount)],
                ].map(([label, val]) => (
                  <article
                    key={label}
                    className="rounded-lg border border-[#e0e0da] bg-[#fcfcfa] p-3.5">
                    <p className="text-xs text-[#686a64]">{label}</p>
                    <p className="mt-1.5 text-base font-semibold text-[#20221f]">{val}</p>
                  </article>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#eeeeea] bg-[#f8f8f5] px-4 py-3 text-xs text-[#4c4e48]">
                <span>
                  <strong>Settled at:</strong> {formatDisplayDateTime(settlement.settledAt)}
                </span>
                <span>
                  <strong>Deposit Tx:</strong>{" "}
                  <code className="font-mono">{settlement.depositTransactionId}</code>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <strong>Refund status:</strong>{" "}
                  {settlement.refundStatus ? (
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-semibold ${statusTone(settlement.refundStatus)}`}>
                      {settlement.refundStatus}
                    </span>
                  ) : (
                    "No refund due"
                  )}
                </span>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                {settlement.refundAmount > 0 &&
                  settlement.refundStatus?.toUpperCase() === "PENDING" && (
                    <form
                      onSubmit={handleConfirmRefund}
                      className="space-y-3 rounded-lg border border-[#e0e0da] p-4">
                      <div>
                        <h3 className="text-sm font-semibold text-[#20221f]">
                          Confirm Deposit Refund ({formatMoney(settlement.refundAmount)})
                        </h3>
                        <p className="mt-0.5 text-xs text-[#64665f]">
                          Enter the bank transfer or payment gateway refund reference once disbursed.
                        </p>
                      </div>
                      <input
                        required
                        maxLength={100}
                        value={refundReference}
                        onChange={(e) => setRefundReference(e.target.value)}
                        placeholder="e.g. VNPAY-REF-20261228-01"
                        className={fieldClass}
                      />
                      <Button type="submit" variant="primary" disabled={settlingAction}>
                        {settlingAction ? "Confirming…" : "Confirm refund transfer"}
                      </Button>
                    </form>
                  )}

                {settlement.outstandingAmount > 0 && (
                  <form
                    onSubmit={handleRecordManualPayment}
                    className="space-y-3 rounded-lg border border-[#e0e0da] p-4">
                    <div>
                      <h3 className="text-sm font-semibold text-[#20221f]">
                        Record Outstanding Damage Payment (
                        {formatMoney(settlement.outstandingAmount)} remaining)
                      </h3>
                      <p className="mt-0.5 text-xs text-[#64665f]">
                        When approved damage exceeds the security deposit, record the photographer&apos;s supplemental payment here.
                      </p>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        required
                        maxLength={100}
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        placeholder="Bank / receipt reference…"
                        className={fieldClass}
                      />
                      <input
                        required
                        type="number"
                        min={1}
                        max={settlement.outstandingAmount}
                        step="any"
                        value={paymentAmount}
                        onChange={(e) => setPaymentAmount(e.target.value)}
                        placeholder="Amount (VND)"
                        className={fieldClass}
                      />
                    </div>
                    <Button type="submit" variant="primary" disabled={settlingAction}>
                      {settlingAction ? "Recording…" : "Record damage payment"}
                    </Button>
                  </form>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* DISPUTE MODAL */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4"
          onClick={() => {
            if (!saving) setSelected(null);
          }}>
          <section
            role="dialog"
            aria-modal="true"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg border border-[#e0e0da] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#64665f]">
                  {selected.category} · {selected.disputeId}
                </p>
                <h2 className="mt-1 text-lg font-semibold text-[#20221f]">{selected.subject}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label={messages.common.close}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]">
                <X size={18} />
              </button>
            </div>

            <p className="mt-4 rounded-md bg-[#f8f8f5] p-3 text-sm text-[#343630]">
              {selected.description}
            </p>

            <div className="mt-4 grid gap-2 text-xs text-[#686a64] sm:grid-cols-2">
              <p>
                <strong className="text-[#343630]">Opened by:</strong> {selected.openedByName}
              </p>
              <p>
                <strong className="text-[#343630]">Against:</strong>{" "}
                {selected.againstUserName || "—"}
              </p>
              <p>
                <strong className="text-[#343630]">Order ID:</strong> {selected.orderId || "—"}
              </p>
              <p>
                <strong className="text-[#343630]">Current status:</strong> {selected.status}
              </p>
            </div>

            {selected.orderId && (
              <div className="mt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => jumpToSettlement(selected.orderId!)}>
                  Open Order Deposit Settlement
                  <ArrowRight size={13} />
                </Button>
              </div>
            )}

            <div className="mt-5 border-t border-[#eeeeea] pt-4">
              <label className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                Assign to active admin
              </label>
              <div className="mt-2 flex gap-2">
                <select
                  value={assignAdminId}
                  onChange={(e) => setAssignAdminId(e.target.value)}
                  className={`${fieldClass} flex-1`}>
                  <option value="">Unassigned</option>
                  {admins.map((admin) => (
                    <option key={admin.userId} value={admin.userId}>
                      {admin.fullName} ({admin.email})
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={saving}
                  onClick={() => void handleAssign()}>
                  Assign
                </Button>
              </div>
            </div>

            <form
              onSubmit={handleStatusSubmit}
              className="mt-5 space-y-3 border-t border-[#eeeeea] pt-4">
              <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                Update Status
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as AdminDisputeStatus)}
                  className={`${fieldClass} font-normal normal-case`}>
                  {DISPUTE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                Resolution Note (Required for Case Update)
                <div className="mb-1 flex flex-wrap gap-1.5 pt-1 font-normal normal-case">
                  {[
                    "Refund approved and processed.",
                    "Resolved after reviewing check-in/check-out evidence from both parties.",
                    "Closed — no platform or darkroom policy violation found.",
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setResolutionNote(preset)}
                      className="rounded-full border border-[#d8d8d1] bg-[#f8f8f5] px-2.5 py-1 text-[11px] font-medium text-[#454741] hover:border-[#39724b] hover:text-[#39724b]">
                      {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  maxLength={2000}
                  required={nextStatus !== "OPEN"}
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  placeholder="Explain resolution decision (max 2000 characters)…"
                  className="w-full rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm font-normal normal-case text-[#343630] outline-none focus:border-[#39724b]"
                />
              </label>
              {modalError && (
                <p role="alert" className="rounded-md bg-[#fdf1ef] px-3 py-2 text-xs text-[#7d372f]">
                  {modalError}
                </p>
              )}
              <ModalActions>
                <Button type="button" variant="secondary" onClick={() => setSelected(null)}>
                  Close
                </Button>
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? "Updating…" : "Save status"}
                </Button>
              </ModalActions>
            </form>
          </section>
        </div>
      )}

      {/* DAMAGE REPORT ADJUDICATION MODAL */}
      {selectedDamage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4"
          onClick={() => {
            if (!savingDamage) setSelectedDamage(null);
          }}>
          <section
            role="dialog"
            aria-modal="true"
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-lg border border-[#e0e0da] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#64665f]">
                  {selectedDamage.severity} · {selectedDamage.status}
                </p>
                <h2 className="mt-1 text-lg font-semibold text-[#20221f]">
                  Adjudicate Damage Report
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDamage(null)}
                aria-label={messages.common.close}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]">
                <X size={18} />
              </button>
            </div>

            <p className="mt-4 rounded-md bg-[#f8f8f5] p-3 text-sm text-[#343630]">
              {selectedDamage.description}
            </p>

            <dl className="mt-4 divide-y divide-[#eeeeea] text-xs">
              {[
                ["Order ID", selectedDamage.orderId],
                ["Schedule ID", selectedDamage.scheduleId],
                ["Condition before", selectedDamage.conditionBefore || "—"],
                ["Condition after", selectedDamage.conditionAfter || "—"],
                ["Provider repair estimate", formatMoney(selectedDamage.repairEstimate)],
                ["Current approved cost", formatMoney(selectedDamage.finalCost)],
              ].map(([label, val]) => (
                <div key={label} className="flex justify-between gap-4 py-2">
                  <dt className="text-[#64665f]">{label}</dt>
                  <dd className="max-w-[65%] break-all text-right font-medium text-[#20221f]">
                    {val}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              {selectedDamage.evidenceUrl ? (
                <a
                  href={selectedDamage.evidenceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#39724b] hover:underline">
                  Open evidence URL <ExternalLink size={13} />
                </a>
              ) : (
                <span className="text-xs text-[#64665f]">No external evidence link attached</span>
              )}
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => jumpToSettlement(selectedDamage.orderId)}>
                Manage Deposit Settlement
                <ArrowRight size={13} />
              </Button>
            </div>

            {TERMINAL_STATUSES.has(selectedDamage.status.toUpperCase()) ? (
              <div className="mt-5 rounded-md border border-[#e0e0da] bg-[#fcfcfa] p-3.5 text-xs text-[#343630]">
                <p className="font-semibold">
                  Final decision ({selectedDamage.status}):{" "}
                  {formatMoney(selectedDamage.finalCost)}
                </p>
                {selectedDamage.resolutionNote && (
                  <p className="mt-1 text-[#64665f]">{selectedDamage.resolutionNote}</p>
                )}
                <ModalActions className="mt-4">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setSelectedDamage(null)}>
                    Close
                  </Button>
                </ModalActions>
              </div>
            ) : (
              <form
                onSubmit={handleResolveDamageSubmit}
                className="mt-5 space-y-3 border-t border-[#eeeeea] pt-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                    Decision Status
                    <select
                      value={damageNextStatus}
                      onChange={(e) =>
                        setDamageNextStatus(e.target.value as DamageReportResolutionStatus)
                      }
                      className={`${fieldClass} font-normal normal-case`}>
                      {DAMAGE_RESOLUTION_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>

                  {damageNextStatus === "RESOLVED" && (
                    <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                      Approved Final Cost (VND)
                      <input
                        required
                        type="number"
                        min={0}
                        step="1000"
                        value={damageFinalCost}
                        onChange={(e) => setDamageFinalCost(e.target.value)}
                        className={`${fieldClass} font-normal normal-case`}
                      />
                    </label>
                  )}
                </div>

                <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
                  Resolution Note (Required)
                  <div className="mb-1 flex flex-wrap gap-1.5 pt-1 font-normal normal-case">
                    {[
                      "Approved repair cost based on check-out inspection and lab quote.",
                      "Marked under review — requested clearer photo of lens/enlarger condition.",
                      "Rejected — normal analog wear and tear, no deposit deduction.",
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDamageResolutionNote(preset)}
                        className="rounded-full border border-[#d8d8d1] bg-[#f8f8f5] px-2.5 py-1 text-[11px] font-medium text-[#454741] hover:border-[#39724b] hover:text-[#39724b]">
                        {preset}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={3}
                    required
                    maxLength={1000}
                    value={damageResolutionNote}
                    onChange={(e) => setDamageResolutionNote(e.target.value)}
                    placeholder="Explain damage adjudication and approved cost (max 1000 chars)…"
                    className="w-full rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm font-normal normal-case text-[#343630] outline-none focus:border-[#39724b]"
                  />
                </label>

                {damageModalError && (
                  <p
                    role="alert"
                    className="rounded-md bg-[#fdf1ef] px-3 py-2 text-xs text-[#7d372f]">
                    {damageModalError}
                  </p>
                )}

                <ModalActions>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={savingDamage}
                    onClick={() => setSelectedDamage(null)}>
                    Close
                  </Button>
                  <Button type="submit" variant="primary" disabled={savingDamage}>
                    {savingDamage ? "Saving…" : "Save damage decision"}
                  </Button>
                </ModalActions>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
