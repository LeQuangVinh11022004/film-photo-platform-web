"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { X } from "lucide-react";
import { listAdminBookings, getAdminBookingById, markAdminBookingNoShow } from "@/features/admin-booking/api";
import type { AdminBooking, AdminBookingDetail } from "@/features/admin-booking/types";
import {
	getAdminTransactionById,
	getAdminTransactionSummary,
	listAdminTransactions,
} from "@/features/admin-platform/api";
import type { AdminTransaction, AdminTransactionSummary } from "@/features/admin-platform/types";
import { Button, ModalFooter } from "@/shared/components/Button";
import { PageHeader } from "@/shared/components/PageHeader";
import { AdminPagination } from "@/shared/components/AdminPagination";
import { useAdminLanguage } from "@/shared/providers/AdminLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import { formatVietnamDateOnly, formatVietnamDateTime } from "@/shared/utils/scheduleTimezone";
import type { PagedResponse } from "@/types";

const pageSize = 5;
const fieldClassName = "h-10 rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

function errorMessage(error: unknown, common: { requestFailed: string; cannotReach: string; somethingWrong: string }) {
	if (axios.isAxiosError(error)) {
		const data = error.response?.data as { message?: string } | undefined;
		return data?.message ?? (error.response ? common.requestFailed : common.cannotReach);
	}
	return common.somethingWrong;
}

function humanize(value: string) {
	return value.toLowerCase().replace(/(^|_)([a-z])/g, (_, separator: string, letter: string) => `${separator ? " " : ""}${letter.toUpperCase()}`);
}

function currency(value: number, locale: "en" | "vi") {
	return new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value);
}

function dateLabel(value: string, locale: "en" | "vi") {
	return formatVietnamDateOnly(value.slice(0, 10), locale === "vi" ? "vi-VN" : "en-US", { dateStyle: "medium" });
}

export function AdminTransactionsPage() {
	const revalidationVersion = useApiRevalidationVersion();
	const { locale, messages } = useAdminLanguage();
	const t = messages.transactions;
	const [result, setResult] = useState<PagedResponse<AdminBooking> | null>(null);
	const [page, setPage] = useState(1);
	const [status, setStatus] = useState("");
	const [query, setQuery] = useState("");
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [selected, setSelected] = useState<AdminBookingDetail | null>(null);
	const [detailLoading, setDetailLoading] = useState(false);
	const [staffNote, setStaffNote] = useState("");
	const [markingNoShow, setMarkingNoShow] = useState(false);
	const [modalError, setModalError] = useState("");
	const [activeTab, setActiveTab] = useState<"bookings" | "payments">("bookings");
	const [txPage, setTxPage] = useState(1);
	const [txStatus, setTxStatus] = useState("");
	const [txType, setTxType] = useState("");
	const [txFromDate, setTxFromDate] = useState("");
	const [txToDate, setTxToDate] = useState("");
	const [txLoading, setTxLoading] = useState(false);
	const [txResult, setTxResult] = useState<PagedResponse<AdminTransaction> | null>(null);
	const [txSummary, setTxSummary] = useState<AdminTransactionSummary | null>(null);
	const [selectedTx, setSelectedTx] = useState<AdminTransaction | null>(null);

	const invalidTxDateRange = Boolean(txFromDate && txToDate && txToDate < txFromDate);

	useEffect(() => {
		if (activeTab !== "payments" || invalidTxDateRange) return;
		let cancelled = false;
		Promise.all([
			listAdminTransactions({
				status: txStatus || undefined,
				transactionType: txType || undefined,
				fromDate: txFromDate || undefined,
				toDate: txToDate || undefined,
				page: txPage,
				pageSize: 10,
			}),
			getAdminTransactionSummary({
				fromDate: txFromDate || undefined,
				toDate: txToDate || undefined,
			}),
		])
			.then(([list, summary]) => {
				if (!cancelled) {
					setTxResult(list);
					setTxSummary(summary);
					setError("");
				}
			})
			.catch((requestError: unknown) => {
				if (!cancelled) setError(errorMessage(requestError, messages.common));
			})
			.finally(() => {
				if (!cancelled) setTxLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [activeTab, invalidTxDateRange, txPage, txStatus, txType, txFromDate, txToDate, revalidationVersion, messages.common]);

	async function openTransactionDetail(transactionId: string) {
		setDetailLoading(true);
		setError("");
		try {
			setSelectedTx(await getAdminTransactionById(transactionId));
		} catch (requestError) {
			setError(errorMessage(requestError, messages.common));
		} finally {
			setDetailLoading(false);
		}
	}

	useEffect(() => {
		let cancelled = false;
		listAdminBookings({ status: status || undefined, page, pageSize })
			.then((data) => { if (!cancelled) { setResult(data); setError(""); } })
			.catch((requestError: unknown) => { if (!cancelled) setError(errorMessage(requestError, messages.common)); })
			.finally(() => { if (!cancelled) setLoading(false); });
		return () => { cancelled = true; };
	}, [page, status, revalidationVersion, messages.common]);

	const deferredQuery = useDeferredValue(query);
	const rows = useMemo(() => {
		const list = result?.items ?? [];
		const q = deferredQuery.trim().toLowerCase();
		if (!q) return list;
		return list.filter((booking) =>
			`${booking.bookingId} ${booking.photographerName} ${booking.providerName} ${booking.spaceName}`.toLowerCase().includes(q),
		);
	}, [result, deferredQuery]);

	async function openDetails(bookingId: string) {
		setSelected(null);
		setDetailLoading(true);
		setError("");
		setModalError("");
		setStaffNote("");
		try {
			setSelected(await getAdminBookingById(bookingId));
		} catch (requestError) {
			setError(errorMessage(requestError, messages.common));
		} finally {
			setDetailLoading(false);
		}
	}

	async function handleMarkNoShow() {
		if (!selected) return;
		setMarkingNoShow(true);
		setModalError("");
		try {
			await markAdminBookingNoShow(selected.bookingId, staffNote.trim() || null);
			const [updatedDetail, updatedList] = await Promise.all([
				getAdminBookingById(selected.bookingId),
				listAdminBookings({ status: status || undefined, page, pageSize }),
			]);
			setSelected(updatedDetail);
			setResult(updatedList);
			setStaffNote("");
		} catch (requestError) {
			setModalError(errorMessage(requestError, messages.common));
		} finally {
			setMarkingNoShow(false);
		}
	}

	return (
		<div className="mx-auto max-w-375">
			<PageHeader eyebrow={messages.common.adminWorkspace} title={t.title} description={t.description} />
			<div className="mt-4 flex flex-wrap gap-2 border-b border-[#e5e5df] pb-3">
				<button
					type="button"
					onClick={() => { setActiveTab("bookings"); setError(""); }}
					className={`rounded-md px-3.5 py-2 text-sm font-semibold transition-colors ${activeTab === "bookings" ? "bg-[#20221f] text-white" : "border border-[#e0e0da] bg-white text-[#555750] hover:bg-[#f7f7f3]"}`}
				>
					{t.tabs.bookings} ({result?.totalItems ?? 0})
				</button>
				<button
					type="button"
					onClick={() => { setActiveTab("payments"); setError(""); }}
					className={`rounded-md px-3.5 py-2 text-sm font-semibold transition-colors ${activeTab === "payments" ? "bg-[#20221f] text-white" : "border border-[#e0e0da] bg-white text-[#555750] hover:bg-[#f7f7f3]"}`}
				>
					{t.tabs.payments}
				</button>
			</div>
			{(error || (activeTab === "payments" && invalidTxDateRange)) && (
				<p role="alert" className="mt-4 rounded-md border border-[#f0d3cf] bg-[#fdf1ef] px-4 py-3 text-sm text-[#7d372f]">
					{activeTab === "payments" && invalidTxDateRange ? t.invalidDateRange : error}
				</p>
			)}
			{activeTab === "bookings" && <section className="mt-5 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
				<div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
					<div><h2 className="text-base font-semibold text-[#20221f]">{t.bookingSection}</h2><p className="mt-1 text-sm text-[#64665f]">{t.bookingCount.replace("{count}", String(result?.totalItems ?? 0))}</p></div>
					<div className="grid gap-2 sm:grid-cols-[minmax(220px,300px)_210px]">
						<label className="sr-only" htmlFor="booking-search">{messages.common.search}</label>
						<input id="booking-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t.bookingSearchPlaceholder} className={fieldClassName} />
						<label className="sr-only" htmlFor="booking-status">{t.columns.status}</label>
						<select id="booking-status" value={status} onChange={(event) => { setLoading(true); setError(""); setStatus(event.target.value); setPage(1); }} className={fieldClassName}>
							<option value="">{t.bookingAllStatuses}</option>{(Object.keys(t.bookingStatuses) as Array<keyof typeof t.bookingStatuses>).map((option) => <option key={option} value={option}>{t.bookingStatuses[option]}</option>)}
						</select>
					</div>
				</div>
				<div className="overflow-x-auto">
					<table className="w-full min-w-220 border-collapse text-left">
						<thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]"><tr><th className="px-5 py-3">{t.bookingColumns.id}</th><th className="px-4 py-3">{t.columns.customer}</th><th className="px-4 py-3">{t.columns.provider}</th><th className="px-4 py-3">{t.bookingColumns.space}</th><th className="px-4 py-3">{t.columns.amount}</th><th className="px-4 py-3">{t.columns.status}</th><th className="px-4 py-3">{t.columns.date}</th><th className="px-5 py-3 text-right">{t.columns.details}</th></tr></thead>
						<tbody className="divide-y divide-[#eeeeea]">
							{rows.map((booking) => <tr key={booking.bookingId} className="hover:bg-[#fcfcfa]">
								<td className="whitespace-nowrap px-5 py-3.5 text-xs font-semibold text-[#292b27]">{booking.bookingId}</td>
								<td className="px-4 py-3.5 text-sm text-[#4c4e48]">{booking.photographerName}</td>
								<td className="px-4 py-3.5 text-sm text-[#4c4e48]">{booking.providerName}</td>
								<td className="px-4 py-3.5 text-sm text-[#4c4e48]">{booking.spaceName}</td>
								<td className="whitespace-nowrap px-4 py-3.5 text-sm font-semibold text-[#292b27]">{currency(booking.totalAmount, locale)}</td>
								<td className="px-4 py-3.5 text-sm text-[#4c4e48]">{t.bookingStatuses[booking.status.toUpperCase() as keyof typeof t.bookingStatuses] ?? humanize(booking.status)}</td>
								<td className="whitespace-nowrap px-4 py-3.5 text-sm text-[#686a64]">{dateLabel(booking.bookingDate, locale)}</td>
								<td className="px-5 py-3.5 text-right"><button type="button" onClick={() => void openDetails(booking.bookingId)} className="text-sm font-semibold text-[#39724b] hover:underline">{t.columns.details}</button></td>
							</tr>)}
							{loading && <tr><td colSpan={8} className="px-5 py-12 text-center text-sm text-[#64665f]">{messages.common.loading}</td></tr>}
							{!loading && rows.length === 0 && <tr><td colSpan={8} className="px-5 py-12 text-center text-sm text-[#64665f]">{t.bookingNoMatches}</td></tr>}
						</tbody>
					</table>
				</div>
				<AdminPagination page={page} pageSize={pageSize} total={result?.totalItems ?? 0} onPageChange={(nextPage) => { setLoading(true); setError(""); setPage(nextPage); }} messages={messages.common} />
			</section>}
			{activeTab === "payments" && (
				<div className="mt-5 space-y-5">
					{txSummary && (
						<section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
							{[
								[t.summary.netVolume, currency(txSummary.netPaymentVolume, locale), t.summary.totalTransactions.replace("{count}", String(txSummary.totalCount))],
								[t.summary.successfulInflow, currency(txSummary.totalSuccessfulInflow, locale), t.summary.succeeded.replace("{count}", String(txSummary.successCount))],
								[t.summary.totalRefunded, currency(txSummary.totalRefunded, locale), t.summary.pending.replace("{count}", String(txSummary.pendingCount))],
								[t.summary.failed, String(txSummary.failedCount), t.summary.acrossPeriod],
							].map(([label, value, sub]) => (
								<article key={label} className="rounded-lg border border-[#e0e0da] bg-white p-4">
									<p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">{label}</p>
									<p className="mt-2 text-xl font-semibold text-[#20221f]">{value}</p>
									<p className="mt-1 text-xs text-[#64665f]">{sub}</p>
								</article>
							))}
						</section>
					)}
					<section className="overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
						<div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e8e8e2] p-4 sm:px-5">
							<p className="text-sm font-semibold text-[#20221f]">{t.paymentCount.replace("{count}", String(txResult?.totalItems ?? 0))}</p>
							<div className="grid gap-2 sm:grid-cols-4">
								<select aria-label={t.columns.status} value={txStatus} onChange={(e) => { setTxStatus(e.target.value); setTxPage(1); }} className={fieldClassName}>
									<option value="">{t.allStatuses}</option>
									<option value="SUCCESS">{t.paymentStatuses.SUCCESS}</option>
									<option value="PENDING">{t.paymentStatuses.PENDING}</option>
									<option value="FAILED">{t.paymentStatuses.FAILED}</option>
								</select>
								<select aria-label={t.transactionColumns.type} value={txType} onChange={(e) => { setTxType(e.target.value); setTxPage(1); }} className={fieldClassName}>
									<option value="">{t.allTypes}</option>
									<option value="DEPOSIT">{t.transactionTypes.DEPOSIT}</option>
									<option value="DEPOSIT_REFUND">{t.transactionTypes.DEPOSIT_REFUND}</option>
									<option value="FINAL_PAYMENT">{t.transactionTypes.FINAL_PAYMENT}</option>
									<option value="PACKAGE_PURCHASE">{t.transactionTypes.PACKAGE_PURCHASE}</option>
								</select>
								<input type="date" aria-label={t.fromDate} value={txFromDate} onChange={(e) => { setTxFromDate(e.target.value); setTxPage(1); }} className={fieldClassName} />
								<input type="date" aria-label={t.toDate} value={txToDate} onChange={(e) => { setTxToDate(e.target.value); setTxPage(1); }} className={fieldClassName} />
							</div>
						</div>
						<div className="overflow-x-auto">
							<table className="w-full min-w-220 border-collapse text-left text-sm">
								<thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
									<tr>
										<th className="px-5 py-3">{t.transactionColumns.code}</th>
										<th className="px-4 py-3">{t.transactionColumns.customer}</th>
										<th className="px-4 py-3">{t.transactionColumns.provider}</th>
										<th className="px-4 py-3">{t.transactionColumns.type}</th>
										<th className="px-4 py-3">{t.transactionColumns.amount}</th>
										<th className="px-4 py-3">{t.transactionColumns.status}</th>
										<th className="px-5 py-3 text-right">{t.transactionColumns.details}</th>
									</tr>
								</thead>
								<tbody className="divide-y divide-[#eeeeea]">
									{txLoading && <tr><td colSpan={7} className="px-5 py-10 text-center text-[#64665f]">{messages.common.loading}</td></tr>}
									{!txLoading && (txResult?.items ?? []).map((tx) => (
										<tr key={tx.transactionId} className="hover:bg-[#fcfcfa]">
											<td className="px-5 py-3">
												<p className="font-mono text-xs font-semibold text-[#292b27]">{tx.transactionCode || tx.transactionId.slice(0, 8)}</p>
												<p className="text-xs text-[#64665f]">{tx.gatewayName || tx.paymentMethod || "—"}</p>
											</td>
											<td className="px-4 py-3 text-[#4c4e48]">{tx.customerName}</td>
											<td className="px-4 py-3 text-[#4c4e48]">{tx.providerName || "—"}</td>
											<td className="px-4 py-3 text-xs font-medium text-[#555750]">{t.transactionTypes[tx.transactionType.toUpperCase() as keyof typeof t.transactionTypes] ?? humanize(tx.transactionType)}</td>
											<td className="whitespace-nowrap px-4 py-3 font-semibold text-[#292b27]">{currency(tx.amount, locale)}</td>
											<td className="px-4 py-3 text-xs font-semibold text-[#4c4e48]">{t.paymentStatuses[tx.status.toUpperCase() as keyof typeof t.paymentStatuses] ?? tx.status}</td>
											<td className="px-5 py-3 text-right">
												<button type="button" onClick={() => void openTransactionDetail(tx.transactionId)} className="text-sm font-semibold text-[#39724b] hover:underline">
													{t.transactionColumns.details}
												</button>
											</td>
										</tr>
									))}
									{!txLoading && (txResult?.items.length ?? 0) === 0 && <tr><td colSpan={7} className="px-5 py-10 text-center text-[#64665f]">{t.noMatches}</td></tr>}
								</tbody>
							</table>
						</div>
						<AdminPagination page={txPage} pageSize={10} total={txResult?.totalItems ?? 0} onPageChange={setTxPage} messages={messages.common} />
					</section>
				</div>
			)}
			{selectedTx && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4" onClick={() => setSelectedTx(null)}>
					<section role="dialog" aria-modal="true" className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
						<header className="flex items-start justify-between gap-4 border-b border-[#e8e8e2] px-5 py-4">
							<div>
								<p className="font-mono text-xs font-semibold text-[#64665f]">{selectedTx.transactionId}</p>
								<h2 className="mt-1 text-lg font-semibold text-[#20221f]">{t.transactionTypes[selectedTx.transactionType.toUpperCase() as keyof typeof t.transactionTypes] ?? humanize(selectedTx.transactionType)}</h2>
							</div>
							<button type="button" onClick={() => setSelectedTx(null)} aria-label={messages.common.close} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]"><X size={17} /></button>
						</header>
						<div className="flex-1 overflow-y-auto px-5 py-4">
							<dl className="divide-y divide-[#eeeeea] text-sm">
								{[
									[t.detailLabels.amount, currency(selectedTx.amount, locale)],
									[t.detailLabels.status, t.paymentStatuses[selectedTx.status.toUpperCase() as keyof typeof t.paymentStatuses] ?? selectedTx.status],
									[t.detailLabels.orderId, selectedTx.orderId],
									[t.detailLabels.orderTypeStatus, `${humanize(selectedTx.orderType)} · ${humanize(selectedTx.orderStatus)}`],
									[t.detailLabels.customer, selectedTx.customerName],
									[t.detailLabels.provider, selectedTx.providerName || "—"],
									[t.detailLabels.methodGateway, `${selectedTx.paymentMethod || "—"} / ${selectedTx.gatewayName || "—"}`],
									[t.detailLabels.transactionCode, selectedTx.transactionCode || "—"],
									[t.detailLabels.paidAt, selectedTx.paidAt ? formatVietnamDateTime(selectedTx.paidAt, locale === "vi" ? "vi-VN" : "en-US", { dateStyle: "medium", timeStyle: "short" }) : "—"],
								].map(([label, value]) => (
									<div key={label} className="flex justify-between gap-4 py-2.5">
										<dt className="text-[#64665f]">{label}</dt>
										<dd className="text-right font-medium text-[#343630]">{value}</dd>
									</div>
								))}
							</dl>
						</div>
						<ModalFooter>
							<Button type="button" variant="secondary" onClick={() => setSelectedTx(null)}>{messages.common.close}</Button>
						</ModalFooter>
					</section>
				</div>
			)}
			{detailLoading && <p role="status" className="mt-3 text-sm text-[#64665f]">{messages.common.loading}</p>}
			{selected && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4" onClick={() => setSelected(null)}>
					<section role="dialog" aria-modal="true" aria-labelledby="booking-detail-title" className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl" onClick={(event) => event.stopPropagation()}>
						<header className="flex items-start justify-between gap-4 border-b border-[#e8e8e2] px-5 py-4">
							<div>
								<p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#64665f]">{selected.bookingId}</p>
								<h2 id="booking-detail-title" className="mt-1 text-xl font-semibold text-[#20221f]">{selected.spaceName}</h2>
							</div>
							<button type="button" aria-label={messages.common.close} onClick={() => setSelected(null)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]"><X size={17} /></button>
						</header>
						<div className="flex-1 overflow-y-auto px-5 py-4">
							<dl className="divide-y divide-[#eeeeea] text-sm">
								{[[t.columns.customer, `${selected.photographerName} · ${selected.photographerEmail}`], [t.columns.provider, `${selected.providerName} · ${selected.providerEmail}`], ["Phone", selected.providerPhone], ["Address", selected.spaceAddress], [t.bookingDetail.bookingDate, `${dateLabel(selected.bookingDate, locale)} · ${selected.startTime}–${selected.endTime}`], [t.columns.status, t.bookingStatuses[selected.status.toUpperCase() as keyof typeof t.bookingStatuses] ?? humanize(selected.status)], [t.columns.amount, currency(selected.totalAmount, locale)], [t.bookingDetail.package, selected.packageName ? `${selected.packageName}${selected.packagePrice === null ? "" : ` · ${currency(selected.packagePrice, locale)}`}` : "—"]].map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-3"><dt className="text-[#64665f]">{label}</dt><dd className="text-right font-medium text-[#343630]">{value}</dd></div>)}
							</dl>
							<div className="mt-5 border-t border-[#e8e8e2] pt-4">
								<h3 className="text-sm font-semibold text-[#292b27]">{t.bookingDetail.payment}</h3>
								{selected.payment ? <dl className="mt-2 divide-y divide-[#eeeeea] text-sm">{[["Amount", currency(selected.payment.amount, locale)], [t.bookingDetail.method, humanize(selected.payment.paymentMethod)], [t.bookingDetail.status, humanize(selected.payment.status)], [t.bookingDetail.transactionCode, selected.payment.transactionCode || "—"], [t.bookingDetail.paidAt, selected.payment.paidAt ? formatVietnamDateTime(selected.payment.paidAt, locale === "vi" ? "vi-VN" : "en-US", { dateStyle: "medium", timeStyle: "short" }) : "—"]].map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-2"><dt className="text-[#64665f]">{label}</dt><dd className="text-right font-medium text-[#343630]">{value}</dd></div>)}</dl> : <p className="mt-2 text-sm text-[#64665f]">{t.bookingDetail.noPayment}</p>}
							</div>
							{selected.equipment.length > 0 && <div className="mt-5 border-t border-[#e8e8e2] pt-4"><h3 className="text-sm font-semibold text-[#292b27]">{t.bookingDetail.equipment}</h3><ul className="mt-2 divide-y divide-[#eeeeea]">{selected.equipment.map((equipment) => <li key={equipment.equipmentId} className="flex justify-between gap-4 py-2 text-sm"><span>{equipment.name} × {equipment.quantity}</span><span>{currency(equipment.unitPrice, locale)}</span></li>)}</ul></div>}
							{selected.status.toUpperCase() === "CONFIRMED" && (
								<div className="mt-5 border-t border-[#e8e8e2] pt-4">
									<h3 className="text-sm font-semibold text-[#292b27]">{t.bookingDetail.noShowTitle}</h3>
									<p className="mt-1 text-xs text-[#64665f]">{t.bookingDetail.noShowHelp}</p>
									<div className="mt-3 flex flex-col gap-2 sm:flex-row">
										<input
											type="text"
											maxLength={1000}
											value={staffNote}
											onChange={(event) => setStaffNote(event.target.value)}
											placeholder={t.bookingDetail.staffNotePlaceholder}
											className={`${fieldClassName} flex-1`}
										/>
										<Button
											type="button"
											variant="danger"
											disabled={markingNoShow}
											onClick={() => void handleMarkNoShow()}
										>
											{markingNoShow ? t.bookingDetail.updating : t.bookingDetail.markNoShow}
										</Button>
									</div>
									{modalError && <p role="alert" className="mt-2 text-xs text-[#a34d42]">{modalError}</p>}
								</div>
							)}
						</div>
						<ModalFooter>
							<Button type="button" variant="secondary" onClick={() => setSelected(null)}>{messages.common.close}</Button>
						</ModalFooter>
					</section>
				</div>
			)}
		</div>
	);
}
