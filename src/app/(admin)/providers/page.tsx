"use client";

import { useDeferredValue, useEffect, useMemo, useState, type FormEvent } from "react";
import axios from "axios";
import { Check, Download, Eye, Pencil, Trash2, X } from "lucide-react";
import { AdminPagination } from "@/shared/components/AdminPagination";
import { Button, ModalFooter } from "@/shared/components/Button";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { PageHeader } from "@/shared/components/PageHeader";
import {
	deleteAdminProvider,
	getAdminProviderById,
	listAdminProviders,
	updateAdminProvider,
	updateAdminProviderApproval,
} from "@/features/admin-provider/api";
import type {
	AdminProvider,
	AdminProviderApprovalStatus,
	AdminProviderUpdateRequest,
} from "@/features/admin-provider/types";
import type { PagedResponse } from "@/types";
import { showAdminToast } from "@/features/admin-notification/toast";
import { useAdminLanguage } from "@/shared/providers/AdminLanguageProvider";
import type { AdminMessages } from "@/shared/i18n/adminMessages";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import {
	addError,
	optionalText,
	phoneError,
	requiredText,
	validationMessage,
} from "@/shared/utils/validation";

const pageSize = 5;
const fieldClassName =
	"h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

const blankForm: AdminProviderUpdateRequest = {
	businessName: "",
	description: "",
	address: "",
	phone: "",
};

function describeError(error: unknown, common: AdminMessages["common"]) {
	if (axios.isAxiosError(error)) {
		const data = error.response?.data as { message?: string } | undefined;
		return data?.message ?? (error.response ? common.requestFailed : common.cannotReach);
	}
	return common.somethingWrong;
}

function humanize(status: string) {
	return status
		.toLowerCase()
		.replace(/(^|_)([a-z])/g, (_, separator: string, letter: string) => `${separator ? " " : ""}${letter.toUpperCase()}`);
}

function statusTone(status: string) {
	const normalized = status.toUpperCase();
	if (normalized === "APPROVED" || normalized === "ACTIVE") return "bg-[#e5f0e8] text-[#39724b]";
	if (normalized === "REJECTED" || normalized === "INACTIVE") return "bg-[#f5e4e1] text-[#a34d42]";
	return "bg-[#f8edd9] text-[#93651e]";
}

function initials(name: string) {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0) return "?";
	return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("");
}

function exportProviders(rows: AdminProvider[]) {
	const header = ["ID", "Business", "Contact email", "Phone", "Address", "Account status", "Approval", "Description"];
	const csv = [
		header,
		...rows.map((provider) => [
			provider.providerId,
			provider.businessName,
			provider.email,
			provider.phone ?? "",
			provider.address,
			humanize(provider.accountStatus),
			humanize(provider.approvalStatus),
			provider.description ?? "",
		]),
	]
		.map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(","))
		.join("\n");
	const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
	const link = document.createElement("a");
	link.href = url;
	link.download = "film-photo-providers.csv";
	link.click();
	URL.revokeObjectURL(url);
}

export default function ProvidersPage() {
	const revalidationVersion = useApiRevalidationVersion();
	const { messages } = useAdminLanguage();
	const t = messages.providers;
	const [result, setResult] = useState<PagedResponse<AdminProvider> | null>(null);
	const [page, setPage] = useState(1);
	const [approvalStatus, setApprovalStatus] = useState("");
	const [query, setQuery] = useState("");
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [updatingId, setUpdatingId] = useState<string | null>(null);

	const [selectedProvider, setSelectedProvider] = useState<AdminProvider | null>(null);
	const [modalMode, setModalMode] = useState<"edit" | null>(null);
	const [editingProvider, setEditingProvider] = useState<AdminProvider | null>(null);
	const [form, setForm] = useState<AdminProviderUpdateRequest>(blankForm);
	const [saving, setSaving] = useState(false);
	const [formError, setFormError] = useState("");
	const [pendingDeleteProvider, setPendingDeleteProvider] = useState<AdminProvider | null>(null);
	const [deleting, setDeleting] = useState(false);
	const [pendingRejectProvider, setPendingRejectProvider] = useState<AdminProvider | null>(null);
	const [rejectionReason, setRejectionReason] = useState("");
	const [rejectionError, setRejectionError] = useState("");

	const approvalLabel = (status: string) =>
		t.approvals[humanize(status).replaceAll(" ", "") as keyof typeof t.approvals] ?? humanize(status);
	const accountStatusLabel = (status: string) =>
		t.accountStatuses[humanize(status).replaceAll(" ", "") as keyof typeof t.accountStatuses] ?? humanize(status);

	useEffect(() => {
		let cancelled = false;
		listAdminProviders({ approvalStatus: approvalStatus || undefined, page, pageSize })
			.then((data) => {
				if (!cancelled) {
					setResult(data);
					setError("");
				}
			})
			.catch((requestError: unknown) => {
				if (!cancelled) setError(describeError(requestError, messages.common));
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [approvalStatus, page, revalidationVersion, messages]);

	async function refresh() {
		const data = await listAdminProviders({ approvalStatus: approvalStatus || undefined, page, pageSize });
		setResult(data);
	}

	const deferredQuery = useDeferredValue(query);
	const items = useMemo(() => {
		const list = result?.items ?? [];
		const q = deferredQuery.trim().toLowerCase();
		if (!q) return list;
		return list.filter((provider) =>
			`${provider.businessName} ${provider.email} ${provider.phone ?? ""} ${provider.address}`.toLowerCase().includes(q),
		);
	}, [result, deferredQuery]);

	async function changeApproval(
		provider: AdminProvider,
		status: AdminProviderApprovalStatus,
		reason?: string | null,
	) {
		setUpdatingId(provider.providerId);
		setError("");
		try {
			const updated = await updateAdminProviderApproval(provider.providerId, status, reason);
			setResult((current) =>
				current
					? {
							...current,
							items: current.items.map((item) => (item.providerId === updated.providerId ? updated : item)),
						}
					: current,
			);
			if (selectedProvider?.providerId === updated.providerId) {
				setSelectedProvider(updated);
			}
			return true;
		} catch (requestError) {
			const message = describeError(requestError, messages.common);
			if (status === "REJECTED") setRejectionError(message);
			else setError(message);
			return false;
		} finally {
			setUpdatingId(null);
		}
	}

	function openRejectModal(provider: AdminProvider) {
		setPendingRejectProvider(provider);
		setRejectionReason(provider.rejectionReason ?? "");
		setRejectionError("");
	}

	async function submitRejection(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!pendingRejectProvider) return;
		const trimmed = rejectionReason.trim();
		if (!trimmed) {
			setRejectionError(t.rejectionRequired);
			return;
		}
		if (trimmed.length > 1000) {
			setRejectionError(t.rejectionTooLong);
			return;
		}
		setRejectionError("");
		const ok = await changeApproval(pendingRejectProvider, "REJECTED", trimmed);
		if (ok) {
			setPendingRejectProvider(null);
			setRejectionReason("");
		}
	}

	async function viewDetails(provider: AdminProvider) {
		setError("");
		setSelectedProvider(provider);
		try {
			const latest = await getAdminProviderById(provider.providerId);
			setSelectedProvider(latest);
		} catch (requestError) {
			setError(describeError(requestError, messages.common));
		}
	}

	function openEditModal(provider: AdminProvider) {
		setEditingProvider(provider);
		setForm({
			businessName: provider.businessName,
			description: provider.description ?? "",
			address: provider.address,
			phone: provider.phone ?? "",
		});
		setFormError("");
		setModalMode("edit");
	}

	async function handleSaveProvider(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const errors: Record<string, string> = {};

		addError(errors, "businessName", requiredText(form.businessName, t.fields.businessName, { min: 2, max: 200 }));
		addError(errors, "address", requiredText(form.address, t.fields.address, { min: 5, max: 500 }));
		addError(errors, "description", optionalText(form.description, t.fields.description, 4000));
		addError(errors, "phone", phoneError(form.phone, { required: false }));

		const validationError = validationMessage(errors);
		if (validationError) {
			setFormError(validationError);
			return;
		}

		if (!editingProvider) return;

		setSaving(true);
		setFormError("");
		try {
			const updated = await updateAdminProvider(editingProvider.providerId, {
				businessName: form.businessName.trim(),
				description: form.description?.trim() || null,
				address: form.address.trim(),
				phone: form.phone?.trim() || null,
			});
			if (selectedProvider?.providerId === updated.providerId) {
				setSelectedProvider(updated);
			}
			setModalMode(null);
			await refresh();
		} catch (requestError) {
			setFormError(describeError(requestError, messages.common));
		} finally {
			setSaving(false);
		}
	}

	async function confirmDelete() {
		if (!pendingDeleteProvider) return;
		setDeleting(true);
		setError("");
		try {
			await deleteAdminProvider(pendingDeleteProvider.providerId);
			if (selectedProvider?.providerId === pendingDeleteProvider.providerId) {
				setSelectedProvider(null);
			}
			setPendingDeleteProvider(null);
			if (result?.items.length === 1 && page > 1) {
				setPage(page - 1);
			} else {
				await refresh();
			}
		} catch (requestError) {
			setError(describeError(requestError, messages.common));
		} finally {
			setDeleting(false);
		}
	}

	const accountActions = (provider: AdminProvider) => (
		<div className="flex flex-wrap items-center justify-end gap-2">
			<Button type="button" size="sm" variant="secondary" onClick={() => void viewDetails(provider)}>
				<Eye size={14} />
				{t.actions.view}
			</Button>
			{provider.approvalStatus.toUpperCase() !== "APPROVED" && (
				<Button
					type="button"
					size="sm"
					variant="primary"
					disabled={updatingId === provider.providerId}
					onClick={() => void changeApproval(provider, "APPROVED")}
				>
					<Check size={14} />
					{t.actions.approve}
				</Button>
			)}
			{provider.approvalStatus.toUpperCase() !== "REJECTED" && (
				<Button
					type="button"
					size="sm"
					variant="dangerOutline"
					disabled={updatingId === provider.providerId}
					onClick={() => openRejectModal(provider)}
				>
					<X size={14} />
					{t.actions.reject}
				</Button>
			)}
		</div>
	);

	return (
		<div className="mx-auto max-w-375">
			<div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
				<div className="min-w-0 flex-1">
					<PageHeader
						eyebrow={messages.common.adminWorkspace}
						title={t.title}
						description={t.description}
					/>
				</div>
				<div className="flex shrink-0 flex-wrap items-center gap-2.5 sm:pt-2">
					<button
						type="button"
						onClick={() => {
							exportProviders(items);
							showAdminToast({ title: messages.toast.exported, message: messages.toast.exportedDetail, tone: "info" });
						}}
						className="inline-flex h-10 items-center gap-2 rounded-md border border-[#d8d8d1] bg-white px-4 text-sm font-semibold text-[#343630] transition-colors hover:bg-[#f4f4f0]"
					>
						<Download size={16} />
						{messages.common.exportCsv}
					</button>
				</div>
			</div>

			{error && (
				<p role="alert" className="mt-4 rounded-md border border-[#f0d3cf] bg-[#fdf1ef] px-4 py-3 text-sm text-[#7d372f]">
					{error}
				</p>
			)}

			<section className="mt-5 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
				<div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
					<div>
						<h2 className="text-base font-semibold text-[#20221f]">{t.directory}</h2>
						<p className="mt-1 text-sm text-[#6b6d67]">
							{t.total.replace("{count}", String(result?.totalItems ?? 0))}
						</p>
					</div>
					<div className="grid gap-2 sm:grid-cols-[minmax(180px,260px)_170px]">
						<label className="sr-only" htmlFor="provider-search">
							{messages.common.search}
						</label>
						<input
							id="provider-search"
							value={query}
							onChange={(event) => setQuery(event.target.value)}
							placeholder={t.searchPlaceholder}
							className={fieldClassName}
						/>
						<label className="sr-only" htmlFor="provider-status">
							{t.columns.status}
						</label>
						<select
							id="provider-status"
							value={approvalStatus}
							onChange={(event) => {
								setLoading(true);
								setError("");
								setApprovalStatus(event.target.value);
								setPage(1);
							}}
							className={fieldClassName}
						>
							<option value="">{t.allApprovals}</option>
							<option value="PENDING">{t.approvals.Pending}</option>
							<option value="APPROVED">{t.approvals.Approved}</option>
							<option value="REJECTED">{t.approvals.Rejected}</option>
						</select>
					</div>
				</div>
				<div className="overflow-x-auto">
					<table className="w-full min-w-175 border-collapse text-left">
						<thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#6b6d67]">
							<tr>
								<th className="px-5 py-3">{t.columns.provider}</th>
								<th className="px-4 py-3">{t.columns.address}</th>
								<th className="px-4 py-3">{t.columns.status}</th>
								<th className="px-5 py-3 text-right">{t.columns.actions}</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-[#eeeeea]">
							{items.map((provider) => (
								<tr key={provider.providerId} className="transition-colors hover:bg-[#fcfcfa]">
									<td className="px-5 py-3.5">
										<div className="flex items-center gap-3">
											<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e9eee7] text-xs font-semibold text-[#45644a]">
												{initials(provider.businessName)}
											</span>
											<div className="min-w-0">
												<p className="truncate text-sm font-semibold text-[#292b27]">{provider.businessName}</p>
												<p className="mt-0.5 truncate text-xs text-[#6b6d67]">
													{provider.email}
													{provider.phone ? ` · ${provider.phone}` : ""}
												</p>
											</div>
										</div>
									</td>
									<td className="max-w-64 px-4 py-3.5">
										<p className="line-clamp-2 text-sm text-[#4c4e48]" title={provider.address}>
											{provider.address}
										</p>
									</td>
									<td className="px-4 py-3.5">
										<div className="flex flex-col items-start gap-1.5">
											<span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone(provider.approvalStatus)}`}>
												{approvalLabel(provider.approvalStatus)}
											</span>
											<span className="text-xs text-[#6b6d67]">
												{t.accountLabel.replace("{status}", accountStatusLabel(provider.accountStatus))}
											</span>
										</div>
									</td>
									<td className="px-5 py-3.5">{accountActions(provider)}</td>
								</tr>
							))}
							{loading && (
								<tr>
									<td colSpan={4} className="px-5 py-12 text-center text-sm text-[#6b6d67]">
										{messages.common.loading}
									</td>
								</tr>
							)}
							{!loading && items.length === 0 && (
								<tr>
									<td colSpan={4} className="px-5 py-12 text-center text-sm text-[#6b6d67]">
										{t.noMatches}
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
						setError("");
						setPage(nextPage);
					}}
					messages={messages.common}
				/>
			</section>

			{selectedProvider && !modalMode && (
				<div
					className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4"
					onClick={() => setSelectedProvider(null)}
				>
					<section
						role="dialog"
						aria-modal="true"
						aria-labelledby="provider-detail-title"
						className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl"
						onClick={(event) => event.stopPropagation()}
					>
						<header className="flex items-start justify-between gap-4 border-b border-[#e8e8e2] px-5 py-4">
							<div className="min-w-0">
								<div className="flex flex-wrap items-center gap-2">
									<span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone(selectedProvider.approvalStatus)}`}>
										{approvalLabel(selectedProvider.approvalStatus)}
									</span>
									<span className="text-xs text-[#6b6d67]">
										{accountStatusLabel(selectedProvider.accountStatus)}
									</span>
								</div>
								<h2 id="provider-detail-title" className="mt-2 text-xl font-semibold text-[#20221f]">
									{selectedProvider.businessName}
								</h2>
								<p className="mt-1 text-sm text-[#6b6d67]">{selectedProvider.email}</p>
							</div>
							<button
								type="button"
								onClick={() => setSelectedProvider(null)}
								aria-label={messages.common.close}
								className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#6b6d67] hover:bg-[#f0f0ec]"
							>
								<X size={18} />
							</button>
						</header>
						<div className="flex-1 overflow-y-auto px-5 py-4">
							<dl className="divide-y divide-[#eeeeea] text-sm">
								{[
									[t.details.phone, selectedProvider.phone || "—"],
									[t.details.address, selectedProvider.address],
									[t.details.description, selectedProvider.description || "—"],
									[t.details.joined, selectedProvider.createdAt ? new Date(selectedProvider.createdAt).toLocaleDateString() : "—"],
									...(selectedProvider.approvedAt ? [[t.details.approvedAt, new Date(selectedProvider.approvedAt).toLocaleString()]] : []),
									...(selectedProvider.rejectionReason ? [[t.details.rejectionReason, selectedProvider.rejectionReason]] : []),
								].map(([label, value]) => (
									<div key={label} className="flex justify-between gap-4 py-2.5">
										<dt className="shrink-0 text-[#6b6d67]">{label}</dt>
										<dd className="text-right font-medium text-[#343630]">{value}</dd>
									</div>
								))}
							</dl>
						</div>
						<ModalFooter className="flex-wrap">
							<Button
								type="button"
								variant="dangerOutline"
								className="sm:mr-auto"
								onClick={() => setPendingDeleteProvider(selectedProvider)}
							>
								<Trash2 size={15} />
								{t.actions.delete}
							</Button>
							<Button type="button" variant="secondary" onClick={() => openEditModal(selectedProvider)}>
								<Pencil size={15} />
								{t.actions.edit}
							</Button>
							{selectedProvider.approvalStatus.toUpperCase() !== "REJECTED" && (
								<Button
									type="button"
									variant="dangerOutline"
									disabled={updatingId === selectedProvider.providerId}
									onClick={() => openRejectModal(selectedProvider)}
								>
									<X size={15} />
									{t.actions.reject}
								</Button>
							)}
							{selectedProvider.approvalStatus.toUpperCase() !== "APPROVED" && (
								<Button
									type="button"
									variant="primary"
									disabled={updatingId === selectedProvider.providerId}
									onClick={() => void changeApproval(selectedProvider, "APPROVED")}
								>
									<Check size={15} />
									{t.actions.approve}
								</Button>
							)}
						</ModalFooter>
					</section>
				</div>
			)}

			{modalMode && editingProvider && (
				<div
					className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/40 p-4"
					onMouseDown={(event) => {
						if (event.target === event.currentTarget) setModalMode(null);
					}}
				>
					<section
						role="dialog"
						aria-modal="true"
						aria-labelledby="provider-form-title"
						className="my-auto flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl"
					>
						<div className="flex items-center justify-between border-b border-[#e8e8e2] px-5 py-4">
							<div>
								<h2 id="provider-form-title" className="text-lg font-semibold text-[#20221f]">
									{t.editTitle}
								</h2>
								<p className="mt-1 text-sm text-[#6b6d67]">
									{t.editDescription.replace("{name}", editingProvider.businessName)}
								</p>
							</div>
							<button
								type="button"
								onClick={() => setModalMode(null)}
								aria-label={messages.common.close}
								className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#686a64] hover:bg-[#f0f0ec]"
							>
								<X size={18} />
							</button>
						</div>
						<form onSubmit={handleSaveProvider} className="flex min-h-0 flex-1 flex-col">
							<div className="grid gap-4 overflow-y-auto p-5 sm:grid-cols-2">
								<label className="grid gap-1.5 text-sm font-medium text-[#454741]">
									{t.fields.businessName}
									<input
										required
										maxLength={200}
										value={form.businessName}
										onChange={(event) => setForm((current) => ({ ...current, businessName: event.target.value }))}
										className={fieldClassName}
									/>
								</label>
								<label className="grid gap-1.5 text-sm font-medium text-[#454741]">
									{t.fields.phone}
									<input
										maxLength={30}
										value={form.phone ?? ""}
										onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
										className={fieldClassName}
									/>
								</label>
								<label className="grid gap-1.5 text-sm font-medium text-[#454741] sm:col-span-2">
									{t.fields.address}
									<input
										required
										maxLength={500}
										value={form.address}
										onChange={(event) => setForm((current) => ({ ...current, address: event.target.value }))}
										className={fieldClassName}
									/>
								</label>
								<label className="grid gap-1.5 text-sm font-medium text-[#454741] sm:col-span-2">
									{t.fields.description}
									<textarea
										rows={3}
										maxLength={4000}
										value={form.description ?? ""}
										onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
										className="rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15"
									/>
								</label>
								{formError && (
									<p role="alert" className="text-sm text-[#a34d42] sm:col-span-2">
										{formError}
									</p>
								)}
							</div>
							<ModalFooter>
								<Button type="button" variant="secondary" onClick={() => setModalMode(null)}>
									{t.cancel}
								</Button>
								<Button type="submit" variant="primary" disabled={saving}>
									{saving ? t.saving : t.save}
								</Button>
							</ModalFooter>
						</form>
					</section>
				</div>
			)}

			{pendingRejectProvider && (
				<div
					className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4"
					onClick={() => {
						if (!updatingId) setPendingRejectProvider(null);
					}}
				>
					<section
						role="dialog"
						aria-modal="true"
						aria-labelledby="reject-provider-title"
						className="w-full max-w-md rounded-lg border border-[#e0e0da] bg-white p-6 shadow-xl"
						onClick={(event) => event.stopPropagation()}
					>
						<h2 id="reject-provider-title" className="text-lg font-semibold text-[#20221f]">
							{t.rejectTitle}
						</h2>
						<p className="mt-1 text-sm text-[#6b6d67]">
							{t.rejectHelp.replace("{name}", pendingRejectProvider.businessName)}
						</p>
						<form onSubmit={submitRejection} className="mt-4 space-y-3">
							<div className="flex flex-wrap gap-1.5">
								{t.rejectPresets.map((preset) => (
									<button
										key={preset}
										type="button"
										onClick={() => setRejectionReason(preset)}
										className="rounded-full border border-[#d8d8d1] bg-[#f8f8f5] px-2.5 py-1 text-[11px] font-medium text-[#454741] hover:border-[#a34d42] hover:text-[#a34d42]"
									>
										{preset}
									</button>
								))}
							</div>
							<textarea
								required
								rows={4}
								maxLength={1000}
								value={rejectionReason}
								onChange={(event) => setRejectionReason(event.target.value)}
								placeholder={t.rejectPlaceholder}
								className="w-full rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm text-[#343630] outline-none focus:border-[#a34d42] focus:ring-2 focus:ring-[#a34d42]/15"
							/>
							{rejectionError && (
								<p role="alert" className="rounded-md border border-[#f0d3cf] bg-[#fdf1ef] px-3 py-2 text-xs text-[#7d372f]">
									{rejectionError}
								</p>
							)}
							<div className="flex flex-col-reverse gap-2 border-t border-[#eeeeea] pt-4 sm:flex-row sm:justify-end">
								<Button
									type="button"
									variant="secondary"
									disabled={updatingId === pendingRejectProvider.providerId}
									onClick={() => setPendingRejectProvider(null)}
								>
									{t.cancel}
								</Button>
								<Button
									type="submit"
									variant="danger"
									disabled={updatingId === pendingRejectProvider.providerId}
								>
									{updatingId === pendingRejectProvider.providerId ? t.rejecting : t.rejectConfirm}
								</Button>
							</div>
						</form>
					</section>
				</div>
			)}

			{pendingDeleteProvider && (
				<ConfirmDeleteDialog
					title={t.deleteTitle}
					description={t.deleteDescription.replace("{name}", pendingDeleteProvider.businessName)}
					confirming={deleting}
					error={error || undefined}
					onCancel={() => {
						if (!deleting) {
							setPendingDeleteProvider(null);
							setError("");
						}
					}}
					onConfirm={() => void confirmDelete()}
				/>
			)}
		</div>
	);
}
