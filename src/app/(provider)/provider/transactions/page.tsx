"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  Download,
  Eye,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { PageHeader } from "@/shared/components/PageHeader";
import { Pagination } from "@/shared/components/Pagination";
import { Button, ModalActions } from "@/shared/components/Button";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import { formatVietnamDateTime } from "@/shared/utils/scheduleTimezone";
import { clearApiCache } from "@/services/apiCache";
import {
  listMyProviderPayments,
  type ProviderPaymentHistory,
} from "@/features/provider-transaction";

const PAGE_SIZE = 20;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatVnd(amount: number): string {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);
}

function getErrorMessage(error: unknown, isVi: boolean): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    if (data?.message) return data.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return isVi
    ? "Không thể tải lịch sử giao dịch. Vui lòng thử lại."
    : "Could not load payment history. Please try again.";
}

function getStatusBadgeClass(status: string): string {
  const upper = status.toUpperCase();
  if (upper === "SUCCESS" || upper === "COMPLETED" || upper === "PAID") {
    return "bg-[#e5f0e8] text-[#2f603e]";
  }
  if (upper === "PENDING" || upper === "PROCESSING") {
    return "bg-[#faf0df] text-[#98651e]";
  }
  if (upper === "FAILED" || upper === "CANCELLED") {
    return "bg-[#f5e4e1] text-[#a34d42]";
  }
  return "bg-[#f0f0ec] text-[#555750]";
}

function getStatusLabel(status: string, isVi: boolean): string {
  const upper = status.toUpperCase();
  if (!isVi) return upper;
  switch (upper) {
    case "SUCCESS":
      return "Thành công";
    case "PENDING":
      return "Đang chờ";
    case "FAILED":
      return "Thất bại";
    case "CANCELLED":
      return "Đã hủy";
    default:
      return status;
  }
}

function getTransactionTypeLabel(txType: string, isVi: boolean): string {
  const upper = txType.toUpperCase();
  switch (upper) {
    case "DEPOSIT":
      return isVi ? "Đặt cọc" : "Deposit";
    case "PAYMENT":
      return isVi ? "Thanh toán" : "Payment";
    case "REFUND":
      return isVi ? "Hoàn tiền" : "Refund";
    case "DAMAGE_PAYMENT":
      return isVi ? "Đền bù hư hỏng" : "Damage payment";
    default:
      return txType;
  }
}

function getOrderTypeLabel(orderType: string, isVi: boolean): string {
  const upper = orderType.toUpperCase();
  switch (upper) {
    case "RENTAL":
      return isVi ? "Đặt chỗ thuê" : "Space / Equipment rental";
    case "PACKAGE_PURCHASE":
      return isVi ? "Mua gói dịch vụ" : "Package purchase";
    default:
      return orderType;
  }
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return formatVietnamDateTime(iso, "vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function exportPaymentsCsv(rows: ProviderPaymentHistory[]) {
  const headers = [
    "Transaction ID",
    "Transaction Code",
    "Order ID",
    "Order Type",
    "Order Status",
    "Customer ID",
    "Customer Name",
    "Transaction Type",
    "Status",
    "Amount (VND)",
    "Payment Method",
    "Gateway",
    "Paid At",
    "Created At",
  ];

  const escapeCell = (value: unknown) =>
    `"${String(value ?? "").replace(/"/g, '""')}"`;

  const content = [
    headers,
    ...rows.map((row) => [
      row.transactionId,
      row.transactionCode ?? "",
      row.orderId,
      row.orderType,
      row.orderStatus,
      row.customerId,
      row.customerName,
      row.transactionType,
      row.status,
      row.amount,
      row.paymentMethod ?? "",
      row.gatewayName ?? "",
      row.paidAt ?? "",
      row.createdAt,
    ]),
  ]
    .map((line) => line.map(escapeCell).join(","))
    .join("\r\n");

  const blob = new Blob(["\uFEFF", content], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "provider-payments.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}

type PaymentSummaryMetrics = {
  totalCount: number;
  successfulInflow: number;
  pendingCount: number;
  pendingAmount: number;
  refundCount: number;
  refundAmount: number;
};

const initialSummary: PaymentSummaryMetrics = {
  totalCount: 0,
  successfulInflow: 0,
  pendingCount: 0,
  pendingAmount: 0,
  refundCount: 0,
  refundAmount: 0,
};

export default function ProviderTransactionsPage() {
  const revalidationVersion = useApiRevalidationVersion();
  const { locale, messages } = useProviderLanguage();
  const isVi = locale === "vi";
  const tx = messages.transactions;

  const [items, setItems] = useState<ProviderPaymentHistory[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [summary, setSummary] = useState<PaymentSummaryMetrics>(initialSummary);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const deferredQuery = useDeferredValue(searchQuery);
  const trimmedUuidOrder = useMemo(() => {
    const candidate = deferredQuery.trim();
    return UUID_REGEX.test(candidate) ? candidate : undefined;
  }, [deferredQuery]);

  const [selectedPayment, setSelectedPayment] =
    useState<ProviderPaymentHistory | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadPayments() {
      let pageResult = await listMyProviderPayments({
        status: statusFilter || undefined,
        transactionType: typeFilter || undefined,
        orderId: trimmedUuidOrder,
        page,
        pageSize: PAGE_SIZE,
      });

      // If user pasted a Transaction ID or Customer ID UUID rather than an Order ID, fall back to unfiltered query for client-side UUID matching
      if (trimmedUuidOrder && pageResult.items.length === 0) {
        pageResult = await listMyProviderPayments({
          status: statusFilter || undefined,
          transactionType: typeFilter || undefined,
          page: 1,
          pageSize: 100,
        });
      }

      const firstSummaryPage = await listMyProviderPayments({
        page: 1,
        pageSize: 100,
      });
      let allForSummary = [...firstSummaryPage.items];
      const extraPages = Math.min(firstSummaryPage.totalPages ?? 1, 5) - 1;
      if (extraPages > 0) {
        const rest = await Promise.all(
          Array.from({ length: extraPages }, (_, idx) =>
            listMyProviderPayments({ page: idx + 2, pageSize: 100 }),
          ),
        );
        for (const p of rest) {
          allForSummary = allForSummary.concat(p.items);
        }
      }

      if (cancelled) return;

      let successfulInflow = 0;
      let pendingCount = 0;
      let pendingAmount = 0;
      let refundCount = 0;
      let refundAmount = 0;

      for (const row of allForSummary) {
        const st = row.status.toUpperCase();
        const tp = row.transactionType.toUpperCase();
        const amt = Math.abs(Number(row.amount) || 0);
        if (tp === "REFUND") {
          if (st === "SUCCESS" || st === "PENDING") {
            refundCount += 1;
            refundAmount += amt;
          }
        } else if (st === "SUCCESS") {
          successfulInflow += amt;
        } else if (st === "PENDING") {
          pendingCount += 1;
          pendingAmount += amt;
        }
      }

      setItems(pageResult.items);
      setTotalItems(pageResult.totalItems);
      setSummary({
        totalCount: firstSummaryPage.totalItems,
        successfulInflow,
        pendingCount,
        pendingAmount,
        refundCount,
        refundAmount,
      });
      setError("");
    }

    loadPayments()
      .catch((err: unknown) => {
        if (!cancelled) setError(getErrorMessage(err, isVi));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    page,
    statusFilter,
    typeFilter,
    trimmedUuidOrder,
    reloadKey,
    revalidationVersion,
    isVi,
  ]);

  const visibleItems = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter((row) =>
      [
        row.transactionId,
        row.transactionCode,
        row.orderId,
        row.customerId,
        row.customerName,
        row.orderType,
        row.orderStatus,
        row.transactionType,
        row.paymentMethod,
        row.gatewayName,
        row.status,
      ]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q)),
    );
  }, [items, deferredQuery]);

  function handleRefresh() {
    clearApiCache();
    setLoading(true);
    setReloadKey((k) => k + 1);
  }

  function handleResetFilters() {
    setLoading(true);
    setSearchQuery("");
    setStatusFilter("");
    setTypeFilter("");
    setPage(1);
  }

  const hasActiveFilters = Boolean(
    searchQuery.trim() || statusFilter || typeFilter,
  );

  const summaryCards = [
    {
      title: isVi ? "Tổng giao dịch" : "Total transactions",
      value: String(summary.totalCount),
      subtitle: isVi
        ? "Toàn bộ giao dịch đơn hàng của bạn"
        : "All recorded provider order transactions",
      icon: ReceiptText,
      tone: "bg-[#eaf0f8] text-[#426a9b]",
    },
    {
      title: isVi ? "Thanh toán thành công" : "Successful inflow",
      value: formatVnd(summary.successfulInflow),
      subtitle: isVi
        ? "Tổng tiền cọc & thanh toán đã ghi nhận"
        : "Confirmed deposits & customer payments",
      icon: CheckCircle2,
      tone: "bg-[#e9eee7] text-[#39724b]",
    },
    {
      title: isVi ? "Đang chờ xử lý" : "Pending payments",
      value: formatVnd(summary.pendingAmount),
      subtitle: isVi
        ? `${summary.pendingCount} giao dịch đang chờ`
        : `${summary.pendingCount} pending transactions`,
      icon: Clock3,
      tone: "bg-[#faf0df] text-[#98651e]",
    },
    {
      title: isVi ? "Hoàn tiền" : "Refunds",
      value: formatVnd(summary.refundAmount),
      subtitle: isVi
        ? `${summary.refundCount} giao dịch hoàn tiền`
        : `${summary.refundCount} refund transactions`,
      icon: RotateCcw,
      tone: "bg-[#fbefed] text-[#a34d42]",
    },
  ];

  return (
    <div className="mx-auto max-w-375 space-y-5 pb-8">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <PageHeader
          eyebrow={messages.common.providerWorkspace}
          title={tx.title}
          description={tx.description}
        />
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={handleRefresh}
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            {isVi ? "Làm mới" : "Refresh"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={visibleItems.length === 0}
            onClick={() => exportPaymentsCsv(visibleItems)}
          >
            <Download size={15} />
            {messages.common.exportCsv}
          </Button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <article
              key={card.title}
              className="rounded-xl border border-[#e0e0da] bg-white p-5 transition-shadow hover:shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium text-[#686a64]">
                  {card.title}
                </p>
                <div className={`rounded-lg p-2 ${card.tone}`}>
                  <Icon size={18} />
                </div>
              </div>
              <p className="mt-3 wrap-break-word text-2xl font-semibold tracking-tight text-[#20221f]">
                {card.value}
              </p>
              <p className="mt-1.5 text-xs text-[#6e7069]">{card.subtitle}</p>
            </article>
          );
        })}
      </section>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-4 py-3 text-sm text-[#9c4339]"
        >
          {error}
        </p>
      )}

      {/* Filters & Table */}
      <section className="overflow-hidden rounded-xl border border-[#e0e0da] bg-white">
        <div className="grid gap-3 border-b border-[#eeeeea] p-4 md:grid-cols-[minmax(220px,1fr)_200px_180px_auto]">
          <div className="relative">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6e7069]"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => {
                const next = event.target.value;
                if (
                  UUID_REGEX.test(next.trim()) !==
                  UUID_REGEX.test(searchQuery.trim())
                ) {
                  setLoading(true);
                }
                setSearchQuery(next);
                setPage(1);
              }}
              placeholder={
                isVi
                  ? "Tìm khách hàng, mã giao dịch hoặc Order UUID..."
                  : "Search customer, transaction code, or Order UUID..."
              }
              className="h-10 w-full rounded-md border border-[#d8d8d1] bg-white pl-9 pr-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15"
            />
          </div>

          <select
            aria-label={isVi ? "Loại giao dịch" : "Transaction type"}
            value={typeFilter}
            onChange={(event) => {
              setLoading(true);
              setTypeFilter(event.target.value);
              setPage(1);
            }}
            className="h-10 rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b]"
          >
            <option value="">
              {isVi ? "Tất cả loại giao dịch" : "All transaction types"}
            </option>
            <option value="DEPOSIT">
              {isVi ? "Đặt cọc (DEPOSIT)" : "Deposit (DEPOSIT)"}
            </option>
            <option value="PAYMENT">
              {isVi ? "Thanh toán (PAYMENT)" : "Payment (PAYMENT)"}
            </option>
            <option value="REFUND">
              {isVi ? "Hoàn tiền (REFUND)" : "Refund (REFUND)"}
            </option>
            <option value="DAMAGE_PAYMENT">
              {isVi
                ? "Đền bù hư hỏng (DAMAGE_PAYMENT)"
                : "Damage payment (DAMAGE_PAYMENT)"}
            </option>
          </select>

          <select
            aria-label={isVi ? "Trạng thái" : "Payment status"}
            value={statusFilter}
            onChange={(event) => {
              setLoading(true);
              setStatusFilter(event.target.value);
              setPage(1);
            }}
            className="h-10 rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b]"
          >
            <option value="">
              {isVi ? "Tất cả trạng thái" : "All statuses"}
            </option>
            <option value="SUCCESS">
              {isVi ? "Thành công (SUCCESS)" : "Success (SUCCESS)"}
            </option>
            <option value="PENDING">
              {isVi ? "Đang chờ (PENDING)" : "Pending (PENDING)"}
            </option>
            <option value="FAILED">
              {isVi ? "Thất bại (FAILED)" : "Failed (FAILED)"}
            </option>
            <option value="CANCELLED">
              {isVi ? "Đã hủy (CANCELLED)" : "Cancelled (CANCELLED)"}
            </option>
          </select>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="secondary"
              onClick={handleResetFilters}
            >
              {isVi ? "Xóa lọc" : "Reset"}
            </Button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-230 border-collapse text-left">
            <thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.06em] text-[#64665f]">
              <tr>
                <th className="px-5 py-3">
                  {isVi ? "Giao dịch / Đơn hàng" : "Transaction / Order"}
                </th>
                <th className="px-4 py-3">
                  {isVi ? "Khách hàng" : "Customer"}
                </th>
                <th className="px-4 py-3">{isVi ? "Loại" : "Type"}</th>
                <th className="px-4 py-3">
                  {isVi ? "Phương thức" : "Method"}
                </th>
                <th className="px-4 py-3">
                  {isVi ? "Thời gian" : "Date"}
                </th>
                <th className="px-4 py-3">
                  {isVi ? "Trạng thái" : "Status"}
                </th>
                <th className="px-4 py-3 text-right">
                  {isVi ? "Số tiền" : "Amount"}
                </th>
                <th className="px-5 py-3 text-right">
                  {isVi ? "Chi tiết" : "Details"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eeeeea]">
              {loading ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-12 text-center text-sm text-[#777973]"
                  >
                    {isVi
                      ? "Đang tải lịch sử giao dịch…"
                      : "Loading payment transactions…"}
                  </td>
                </tr>
              ) : visibleItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-12 text-center text-sm text-[#777973]"
                  >
                    {hasActiveFilters
                      ? isVi
                        ? "Không tìm thấy giao dịch phù hợp với bộ lọc."
                        : "No payment transactions match your current filters."
                      : isVi
                        ? "Chưa có giao dịch thanh toán nào được ghi nhận."
                        : "No payment transactions have been recorded yet."}
                  </td>
                </tr>
              ) : (
                visibleItems.map((row) => {
                  const isRefund =
                    row.transactionType.toUpperCase() === "REFUND";
                  const displayAmount = Math.abs(Number(row.amount) || 0);
                  const methodText =
                    [row.paymentMethod, row.gatewayName]
                      .filter(Boolean)
                      .join(" · ") || "—";

                  return (
                    <tr
                      key={row.transactionId}
                      className="transition-colors hover:bg-[#fcfcfa]"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-mono text-xs font-semibold text-[#20221f]">
                          {row.transactionCode ||
                            `#${row.transactionId.slice(0, 8)}`}
                        </p>
                        <p className="mt-0.5 text-xs text-[#686a64]">
                          {getOrderTypeLabel(row.orderType, isVi)} ·{" "}
                          <span
                            className="font-mono"
                            title={row.orderId}
                          >
                            #{row.orderId.slice(0, 8)}
                          </span>
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-sm font-medium text-[#20221f]">
                          {row.customerName || "—"}
                        </p>
                        <p
                          className="mt-0.5 font-mono text-xs text-[#777973]"
                          title={row.customerId}
                        >
                          #{row.customerId.slice(0, 8)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-[#343630]">
                        {getTransactionTypeLabel(row.transactionType, isVi)}
                      </td>
                      <td className="px-4 py-3.5 text-sm text-[#686a64]">
                        {methodText}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-sm text-[#686a64]">
                        {formatDateTime(row.paidAt ?? row.createdAt)}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${getStatusBadgeClass(row.status)}`}
                        >
                          {getStatusLabel(row.status, isVi)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <span
                          className={`inline-flex items-center justify-end gap-1 text-sm font-semibold ${
                            isRefund ? "text-[#a34d42]" : "text-[#39724b]"
                          }`}
                        >
                          {isRefund ? (
                            <ArrowUpRight size={14} />
                          ) : (
                            <ArrowDownLeft size={14} />
                          )}
                          {isRefund ? "−" : "+"}
                          {formatVnd(displayAmount)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedPayment(row)}
                          title={
                            isVi
                              ? "Xem chi tiết giao dịch"
                              : "View transaction details"
                          }
                          aria-label={
                            isVi
                              ? `Xem giao dịch ${row.transactionCode || row.transactionId}`
                              : `View transaction ${row.transactionCode || row.transactionId}`
                          }
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#39724b] transition-colors hover:bg-[#e5f0e8]"
                        >
                          <Eye size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-[#e8e8e2] px-5 py-4">
          <Pagination
            currentPage={page}
            totalItems={
              deferredQuery.trim() && !trimmedUuidOrder
                ? visibleItems.length
                : totalItems
            }
            itemsPerPage={PAGE_SIZE}
            onPageChange={(nextPage) => {
              setLoading(true);
              setPage(nextPage);
            }}
          />
        </div>
      </section>

      {/* Transaction Details Modal */}
      {selectedPayment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedPayment(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="provider-payment-detail-title"
            className="my-auto w-full max-w-lg overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#eeeeea] px-5 py-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#64665f]">
                  {isVi ? "Chi tiết giao dịch" : "Payment details"}
                </p>
                <h2
                  id="provider-payment-detail-title"
                  className="mt-1 font-mono text-base font-semibold text-[#20221f]"
                >
                  {selectedPayment.transactionCode ||
                    `#${selectedPayment.transactionId.slice(0, 8)}`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPayment(null)}
                aria-label={isVi ? "Đóng" : "Close"}
                className="flex h-8 w-8 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]"
              >
                <X size={17} />
              </button>
            </div>

            <div className="px-5 py-4">
              <dl className="divide-y divide-[#eeeeea] rounded-lg border border-[#eeeeea] bg-[#fcfcfa] text-sm">
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-xs font-medium text-[#64665f]">
                    Transaction ID
                  </dt>
                  <dd className="break-all font-mono text-xs text-[#20221f]">
                    {selectedPayment.transactionId}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-xs font-medium text-[#64665f]">
                    Order ID
                  </dt>
                  <dd className="break-all font-mono text-xs text-[#20221f]">
                    {selectedPayment.orderId}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-xs font-medium text-[#64665f]">
                    {isVi ? "Khách hàng" : "Customer"}
                  </dt>
                  <dd className="font-medium text-[#20221f]">
                    {selectedPayment.customerName || "—"}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-xs font-medium text-[#64665f]">
                    {isVi ? "Loại đơn hàng" : "Order type / status"}
                  </dt>
                  <dd className="text-[#20221f]">
                    {getOrderTypeLabel(selectedPayment.orderType, isVi)} ·{" "}
                    <span className="font-semibold">
                      {selectedPayment.orderStatus}
                    </span>
                  </dd>
                </div>
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-xs font-medium text-[#64665f]">
                    {isVi ? "Loại giao dịch" : "Transaction type"}
                  </dt>
                  <dd className="font-medium text-[#20221f]">
                    {getTransactionTypeLabel(
                      selectedPayment.transactionType,
                      isVi,
                    )}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-xs font-medium text-[#64665f]">
                    {isVi ? "Số tiền" : "Amount"}
                  </dt>
                  <dd className="font-semibold text-[#20221f]">
                    {formatVnd(Math.abs(Number(selectedPayment.amount) || 0))}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-xs font-medium text-[#64665f]">
                    {isVi ? "Trạng thái" : "Status"}
                  </dt>
                  <dd>
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${getStatusBadgeClass(selectedPayment.status)}`}
                    >
                      {getStatusLabel(selectedPayment.status, isVi)}
                    </span>
                  </dd>
                </div>
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-xs font-medium text-[#64665f]">
                    {isVi ? "Phương thức / Cổng" : "Method / Gateway"}
                  </dt>
                  <dd className="text-[#20221f]">
                    {[
                      selectedPayment.paymentMethod,
                      selectedPayment.gatewayName,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </dd>
                </div>
                {selectedPayment.transactionCode && (
                  <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <dt className="text-xs font-medium text-[#64665f]">
                      {isVi ? "Mã giao dịch" : "Transaction code"}
                    </dt>
                    <dd className="font-mono text-xs text-[#20221f]">
                      {selectedPayment.transactionCode}
                    </dd>
                  </div>
                )}
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-xs font-medium text-[#64665f]">
                    {isVi ? "Thanh toán lúc" : "Paid at"}
                  </dt>
                  <dd className="text-[#20221f]">
                    {formatDateTime(selectedPayment.paidAt)}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-xs font-medium text-[#64665f]">
                    {isVi ? "Tạo lúc" : "Created at"}
                  </dt>
                  <dd className="text-[#20221f]">
                    {formatDateTime(selectedPayment.createdAt)}
                  </dd>
                </div>
              </dl>
            </div>

            <ModalActions className="px-5 py-3.5">
              <Button
                type="button"
                variant="dark"
                onClick={() => setSelectedPayment(null)}
              >
                {isVi ? "Đóng" : "Close"}
              </Button>
            </ModalActions>
          </section>
        </div>
      )}
    </div>
  );
}
