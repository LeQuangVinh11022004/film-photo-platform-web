"use client";

import { useEffect, useState, type FormEvent } from "react";
import axios from "axios";
import { Eye, X } from "lucide-react";
import { AdminPagination } from "@/shared/components/AdminPagination";
import { Button, ModalActions } from "@/shared/components/Button";
import { PageHeader } from "@/shared/components/PageHeader";
import { useAdminLanguage } from "@/shared/providers/AdminLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import type { PagedResponse } from "@/types";
import { listAdminUsers } from "@/features/admin-user/api";
import type { AdminUser } from "@/features/admin-user/types";
import {
	assignAdminDispute,
	getAdminDisputeById,
	listAdminDisputes,
	updateAdminDisputeStatus,
} from "@/features/admin-platform/api";
import type { AdminDispute, AdminDisputeStatus } from "@/features/admin-platform/types";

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
const TERMINAL_STATUSES = new Set<AdminDisputeStatus>(["RESOLVED", "REJECTED", "CLOSED"]);

function errorMessage(error: unknown) {
	if (axios.isAxiosError(error)) {
		const data = error.response?.data as { message?: string } | undefined;
		return data?.message ?? (error.response ? "Request failed." : "Cannot reach the backend.");
	}
	return "Something went wrong.";
}

function statusTone(status: string) {
	const s = status.toUpperCase();
	if (s === "RESOLVED" || s === "CLOSED") return "bg-[#e5f0e8] text-[#39724b]";
	if (s === "REJECTED") return "bg-[#f5e4e1] text-[#a34d42]";
	if (s === "OPEN") return "bg-[#fdf1ef] text-[#a34d42]";
	return "bg-[#f8edd9] text-[#93651e]";
}

export default function AdminDisputesPage() {
	const { messages } = useAdminLanguage();
	const rev = useApiRevalidationVersion();
	const [statusFilter, setStatusFilter] = useState("");
	const [categoryFilter, setCategoryFilter] = useState("");
	const [page, setPage] = useState(1);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [result, setResult] = useState<PagedResponse<AdminDispute> | null>(null);
	const [admins, setAdmins] = useState<AdminUser[]>([]);

	const [selected, setSelected] = useState<AdminDispute | null>(null);
	const [assignAdminId, setAssignAdminId] = useState("");
	const [nextStatus, setNextStatus] = useState<AdminDisputeStatus>("UNDER_REVIEW");
	const [resolutionNote, setResolutionNote] = useState("");
	const [modalError, setModalError] = useState("");
	const [saving, setSaving] = useState(false);

	useEffect(() => {
		let cancelled = false;
		listAdminDisputes({
			status: statusFilter || undefined,
			category: categoryFilter.trim() || undefined,
			page,
			pageSize,
		})
			.then((data) => {
				if (!cancelled) {
					setResult(data);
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

	useEffect(() => {
		listAdminUsers({ role: "ADMIN", status: "ACTIVE", page: 1, pageSize: 50 })
			.then((data) => setAdmins(data.items))
			.catch(() => {});
	}, []);

	async function openDispute(item: AdminDispute) {
		setSelected(item);
		setAssignAdminId(item.assignedAdminUserId ?? "");
		setNextStatus((DISPUTE_STATUSES.includes(item.status as AdminDisputeStatus) ? item.status : "OPEN") as AdminDisputeStatus);
		setResolutionNote(item.resolutionNote ?? "");
		setModalError("");
		try {
			const latest = await getAdminDisputeById(item.disputeId);
			setSelected(latest);
			setAssignAdminId(latest.assignedAdminUserId ?? "");
			setNextStatus(
				(DISPUTE_STATUSES.includes(latest.status as AdminDisputeStatus) ? latest.status : "OPEN") as AdminDisputeStatus,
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
				cur ? { ...cur, items: cur.items.map((r) => (r.disputeId === updated.disputeId ? updated : r)) } : cur,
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
		if (TERMINAL_STATUSES.has(nextStatus) && !trimmedNote) {
			setModalError("Resolution note is required when setting status to RESOLVED, REJECTED, or CLOSED.");
			return;
		}
		if (trimmedNote.length > 2000) {
			setModalError("Resolution note must be at most 2000 characters.");
			return;
		}
		setSaving(true);
		setModalError("");
		try {
			const updated = await updateAdminDisputeStatus(selected.disputeId, nextStatus, trimmedNote || null);
			setSelected(updated);
			setResult((cur) =>
				cur ? { ...cur, items: cur.items.map((r) => (r.disputeId === updated.disputeId ? updated : r)) } : cur,
			);
		} catch (e) {
			setModalError(errorMessage(e));
		} finally {
			setSaving(false);
		}
	}

	return (
		<div className="mx-auto max-w-375">
			<PageHeader
				eyebrow={messages.common.adminWorkspace}
				title={messages.nav.disputes}
				description="Review, assign, and resolve booking or equipment-sharing disputes across the platform."
			/>

			{error && (
				<p role="alert" className="mt-4 rounded-md border border-[#f0d3cf] bg-[#fdf1ef] px-4 py-3 text-sm text-[#7d372f]">
					{error}
				</p>
			)}

			<section className="mt-5 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
				<div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:flex-row sm:items-center sm:justify-between">
					<p className="text-sm font-semibold text-[#20221f]">{result?.totalItems ?? 0} disputes</p>
					<div className="grid gap-2 sm:grid-cols-2">
						<input
							value={categoryFilter}
							onChange={(e) => {
								setCategoryFilter(e.target.value);
								setPage(1);
							}}
							placeholder="Filter by category…"
							className={fieldClass}
						/>
						<select
							value={statusFilter}
							onChange={(e) => {
								setStatusFilter(e.target.value);
								setPage(1);
							}}
							className={fieldClass}
						>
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
										<td className="px-4 py-3.5 text-[#4c4e48]">{item.assignedAdminName || "Unassigned"}</td>
										<td className="px-4 py-3.5">
											<span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone(item.status)}`}>
												{item.status}
											</span>
										</td>
										<td className="px-5 py-3.5 text-right">
											<Button type="button" size="sm" variant="secondary" onClick={() => void openDispute(item)}>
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
					onPageChange={setPage}
					messages={messages.common}
				/>
			</section>

			{selected && (
				<div
					className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4"
					onClick={() => {
						if (!saving) setSelected(null);
					}}
				>
					<section
						role="dialog"
						aria-modal="true"
						className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg border border-[#e0e0da] bg-white p-6 shadow-xl"
						onClick={(e) => e.stopPropagation()}
					>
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
								className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]"
							>
								<X size={18} />
							</button>
						</div>

						<p className="mt-4 rounded-md bg-[#f8f8f5] p-3 text-sm text-[#343630]">{selected.description}</p>

						<div className="mt-4 grid gap-2 text-xs text-[#686a64] sm:grid-cols-2">
							<p>
								<strong className="text-[#343630]">Opened by:</strong> {selected.openedByName}
							</p>
							<p>
								<strong className="text-[#343630]">Against:</strong> {selected.againstUserName || "—"}
							</p>
							<p>
								<strong className="text-[#343630]">Order ID:</strong> {selected.orderId || "—"}
							</p>
							<p>
								<strong className="text-[#343630]">Current status:</strong> {selected.status}
							</p>
						</div>

						<div className="mt-5 border-t border-[#eeeeea] pt-4">
							<label className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
								Assign to active admin
							</label>
							<div className="mt-2 flex gap-2">
								<select
									value={assignAdminId}
									onChange={(e) => setAssignAdminId(e.target.value)}
									className={`${fieldClass} flex-1`}
								>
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
									onClick={() => void handleAssign()}
								>
									Assign
								</Button>
							</div>
						</div>

						<form onSubmit={handleStatusSubmit} className="mt-5 space-y-3 border-t border-[#eeeeea] pt-4">
							<label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
								Update Status
								<select
									value={nextStatus}
									onChange={(e) => setNextStatus(e.target.value as AdminDisputeStatus)}
									className={`${fieldClass} font-normal normal-case`}
								>
									{DISPUTE_STATUSES.map((s) => (
										<option key={s} value={s}>
											{s}
										</option>
									))}
								</select>
							</label>
							<label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
								Resolution Note {TERMINAL_STATUSES.has(nextStatus) ? "(Required)" : "(Optional)"}
								<div className="mb-1 flex flex-wrap gap-1.5 pt-1 font-normal normal-case">
									{[
										"Refund approved and processed.",
										"Resolved after reviewing evidence from both parties.",
										"Closed — no platform policy violation found.",
									].map((preset) => (
										<button
											key={preset}
											type="button"
											onClick={() => setResolutionNote(preset)}
											className="rounded-full border border-[#d8d8d1] bg-[#f8f8f5] px-2.5 py-1 text-[11px] font-medium text-[#454741] hover:border-[#39724b] hover:text-[#39724b]"
										>
											{preset}
										</button>
									))}
								</div>
								<textarea
									rows={3}
									maxLength={2000}
									required={TERMINAL_STATUSES.has(nextStatus)}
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
		</div>
	);
}
