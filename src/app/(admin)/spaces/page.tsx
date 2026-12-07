"use client";

import { useEffect, useState, type FormEvent } from "react";
import axios from "axios";
import { Ban, Eye, Pencil, Plus, RotateCcw, Trash2, X } from "lucide-react";
import {
	createAdminSpace,
	deleteAdminSpace,
	getAdminSpaceById,
	listAdminSpaces,
	updateAdminSpace,
	updateAdminSpaceStatus,
} from "@/features/admin-space/api";
import type { AdminSpace, AdminSpaceRequest } from "@/features/admin-space/types";
import { listAdminProviders } from "@/features/admin-provider/api";
import type { AdminProvider } from "@/features/admin-provider/types";
import { AdminPagination } from "@/shared/components/AdminPagination";
import { PageHeader } from "@/shared/components/PageHeader";
import { useAdminLanguage } from "@/shared/providers/AdminLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import type { PagedResponse } from "@/types";
import {
	addError,
	numberError,
	optionalText,
	requiredText,
	validationMessage,
} from "@/shared/utils/validation";

const pageSize = 5;
const fieldClassName = "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";
type SpaceForm = Omit<AdminSpaceRequest, "capacity"> & { capacity: number | null };
const blankForm: SpaceForm = { providerId: "", name: "", type: "STUDIO", description: "", address: "", capacity: null, status: "INACTIVE" };

function errorMessage(error: unknown) {
	if (axios.isAxiosError(error)) {
		const data = error.response?.data as { message?: string } | undefined;
		return data?.message ?? (error.response ? "The request failed. Please try again." : "Cannot reach the backend. Check that the API is running.");
	}
	return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function statusTone(status: string) {
	return status.toUpperCase() === "ACTIVE" ? "bg-[#e5f0e8] text-[#39724b]" : "bg-[#f0f0ec] text-[#686a64]";
}

export default function AdminSpacesPage() {
	const revalidationVersion = useApiRevalidationVersion();
	const { messages } = useAdminLanguage();
	const [result, setResult] = useState<PagedResponse<AdminSpace> | null>(null);
	const [providers, setProviders] = useState<AdminProvider[]>([]);
	const [page, setPage] = useState(1);
	const [status, setStatus] = useState("");
	const [type, setType] = useState("");
	const [providerId, setProviderId] = useState("");
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");
	const [modalOpen, setModalOpen] = useState(false);
	const [editingSpace, setEditingSpace] = useState<AdminSpace | null>(null);
	const [loadingEditId, setLoadingEditId] = useState<string | null>(null);
	const [selectedSpace, setSelectedSpace] = useState<AdminSpace | null>(null);
	const [togglingSpaceId, setTogglingSpaceId] = useState<string | null>(null);
	const [pendingDeleteSpace, setPendingDeleteSpace] = useState<AdminSpace | null>(null);
	const [deletingSpace, setDeletingSpace] = useState(false);
	const [form, setForm] = useState<SpaceForm>(blankForm);

	useEffect(() => {
		let cancelled = false;
		listAdminProviders({ page: 1, pageSize: 100 })
			.then((data) => { if (!cancelled) setProviders(data.items); })
			.catch((requestError: unknown) => { if (!cancelled) setError(errorMessage(requestError)); });
		return () => { cancelled = true; };
	}, [revalidationVersion]);

	useEffect(() => {
		let cancelled = false;
		listAdminSpaces({ status: status || undefined, type: type || undefined, providerId: providerId || undefined, page, pageSize })
			.then((data) => { if (!cancelled) { setResult(data); setError(""); } })
			.catch((requestError: unknown) => { if (!cancelled) setError(errorMessage(requestError)); })
			.finally(() => { if (!cancelled) setLoading(false); });
		return () => { cancelled = true; };
	}, [page, providerId, status, type, revalidationVersion]);

	function startCreate() {
		setEditingSpace(null);
		setError("");
		setForm({ ...blankForm, providerId: providers[0]?.providerId ?? "" });
		setModalOpen(true);
	}

	async function startEdit(space: AdminSpace) {
		setLoadingEditId(space.spaceId);
		setError("");
		try {
			const latest = await getAdminSpaceById(space.spaceId, true);
			if (!["ACTIVE", "INACTIVE"].includes(latest.status)) {
				throw new Error("This space has an unsupported status and cannot be edited.");
			}
			setEditingSpace(latest);
			setForm({
				providerId: latest.providerId,
				name: latest.name,
				type: latest.type,
				description: latest.description,
				address: latest.address,
				capacity: latest.capacity,
				status: latest.status === "ACTIVE" ? "ACTIVE" : "INACTIVE",
			});
			setModalOpen(true);
		} catch (requestError) {
			setError(errorMessage(requestError));
		} finally {
			setLoadingEditId(null);
		}
	}

	async function viewDetails(space: AdminSpace) {
		setError("");
		setSelectedSpace(space);
		try {
			const latest = await getAdminSpaceById(space.spaceId);
			setSelectedSpace(latest);
		} catch (requestError) {
			setError(errorMessage(requestError));
		}
	}

	async function toggleStatus(space: AdminSpace) {
		const nextStatus: "ACTIVE" | "INACTIVE" = space.status.toUpperCase() === "ACTIVE" ? "INACTIVE" : "ACTIVE";
		setTogglingSpaceId(space.spaceId);
		setError("");
		try {
			const updated = await updateAdminSpaceStatus(space.spaceId, nextStatus);
			setResult((current) =>
				current
					? {
							...current,
							items: current.items.map((item) => (item.spaceId === updated.spaceId ? updated : item)),
						}
					: current,
			);
			if (selectedSpace?.spaceId === updated.spaceId) {
				setSelectedSpace(updated);
			}
		} catch (requestError) {
			setError(errorMessage(requestError));
		} finally {
			setTogglingSpaceId(null);
		}
	}

	async function refresh() {
		const data = await listAdminSpaces({ status: status || undefined, type: type || undefined, providerId: providerId || undefined, page, pageSize });
		setResult(data);
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const errors: Record<string, string> = {};
		addError(errors, "providerId", requiredText(form.providerId, "Provider"));
		addError(errors, "name", requiredText(form.name, "Name", { min: 2, max: 200 }));
		addError(errors, "address", requiredText(form.address, "Address", { min: 5, max: 500 }));
		addError(errors, "capacity", numberError(form.capacity ?? "", "Capacity", { required: true, min: 1, max: 2147483647, integer: true }));
		addError(errors, "type", ["STUDIO", "DARKROOM"].includes(form.type) ? "" : "Select a valid space type.");
		addError(errors, "status", ["ACTIVE", "INACTIVE"].includes(form.status) ? "" : "Select a valid status.");
		addError(errors, "description", optionalText(form.description, "Description", 4000));
		const validationError = validationMessage(errors);
		if (validationError) {
			setError(validationError);
			return;
		}

		setSaving(true);
		setError("");
		try {
			const capacity = form.capacity as number;
			if (editingSpace) await updateAdminSpace(editingSpace.spaceId, { ...form, capacity });
			else await createAdminSpace({ ...form, capacity });
			setModalOpen(false);
			await refresh();
		} catch (requestError) {
			setError(errorMessage(requestError));
		} finally {
			setSaving(false);
		}
	}

	async function handleDelete(space: AdminSpace) {
		setPendingDeleteSpace(space);
	}

	async function confirmDeleteSpace() {
		if (!pendingDeleteSpace) return;
		setError("");
		setDeletingSpace(true);
		try {
			await deleteAdminSpace(pendingDeleteSpace.spaceId);
			setPendingDeleteSpace(null);
			if (result?.items.length === 1 && page > 1) setPage(page - 1);
			else await refresh();
		} catch (requestError) {
			setError(errorMessage(requestError));
		} finally {
			setDeletingSpace(false);
		}
	}

	function handlePageChange(nextPage: number) {
		setLoading(true);
		setPage(nextPage);
	}

	const items = result?.items ?? [];
	const displayedItems = items.filter((space) => !type || space.type.toLowerCase().includes(type.trim().toLowerCase()));
	const setField = <K extends keyof SpaceForm>(key: K, value: SpaceForm[K]) => setForm((current) => ({ ...current, [key]: value }));

	return (
		<div className="mx-auto max-w-375">
			<PageHeader eyebrow="Admin workspace" title="Creative spaces" description="Review and manage provider space listings." />
			<div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div className="grid gap-2 sm:grid-cols-3">
					<select aria-label="Filter by space type" value={type} onChange={(event) => { setLoading(true); setType(event.target.value); setPage(1); }} className={fieldClassName}>
						<option value="">All types</option><option value="STUDIO">STUDIO</option><option value="DARKROOM">DARKROOM</option>
					</select>
					<select aria-label="Filter by status" value={status} onChange={(event) => { setLoading(true); setStatus(event.target.value); setPage(1); }} className={fieldClassName}>
						<option value="">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option>
					</select>
					<select aria-label="Filter by provider" value={providerId} onChange={(event) => { setLoading(true); setProviderId(event.target.value); setPage(1); }} className={fieldClassName}>
						<option value="">All providers</option>{providers.map((provider) => <option key={provider.providerId} value={provider.providerId}>{provider.businessName || provider.email}</option>)}
					</select>
				</div>
				<button type="button" onClick={startCreate} disabled={!providers.length} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#2f603e] disabled:cursor-not-allowed disabled:opacity-50"><Plus size={16} />Add space</button>
			</div>
			{error && <p role="alert" className="mt-4 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-4 py-3 text-sm text-[#9c4339]">{error}</p>}
			<section className="mt-4 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
				<div className="flex items-center justify-between gap-3 border-b border-[#e8e8e2] px-4 py-3 sm:px-5"><h2 className="text-sm font-semibold text-[#20221f]">Space listings</h2><span className="text-xs text-[#777973]">{result?.totalItems ?? 0} total</span></div>
				<div className="overflow-x-auto">
					<table className="w-full min-w-220 border-collapse text-left">
						<thead className="bg-[#f8f8f5] text-xs font-semibold uppercase text-[#777973]"><tr><th className="px-5 py-3">Space</th><th className="px-4 py-3">Provider</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Address</th><th className="px-4 py-3">Capacity</th><th className="px-4 py-3">Status</th><th className="px-5 py-3 text-right">Actions</th></tr></thead>
						<tbody className="divide-y divide-[#eeeeea]">
							{loading ? <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-[#777973]">Loading spaces…</td></tr> : displayedItems.map((space) => (
								<tr key={space.spaceId} className="hover:bg-[#fcfcfa]"><td className="max-w-56 px-5 py-3.5"><p className="truncate text-sm font-semibold text-[#292b27]">{space.name}</p><p className="mt-0.5 truncate text-xs text-[#777973]">{space.spaceId}</p></td><td className="px-4 py-3.5 text-sm text-[#4c4e48]">{space.providerBusinessName || space.providerId}</td><td className="px-4 py-3.5 text-sm text-[#686a64]">{space.type}</td><td className="max-w-60 truncate px-4 py-3.5 text-sm text-[#686a64]">{space.address}</td><td className="px-4 py-3.5 text-sm text-[#686a64]">{space.capacity ?? "—"}</td><td className="px-4 py-3.5"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone(space.status)}`}>{space.status}</span></td><td className="px-5 py-3.5"><div className="flex justify-end gap-1"><button type="button" title="View details" aria-label={`View ${space.name}`} onClick={() => void viewDetails(space)} className="flex h-9 w-9 items-center justify-center rounded-md text-[#555750] hover:bg-[#f0f0ec]"><Eye size={16} /></button><button type="button" title="Edit space" aria-label={`Edit ${space.name}`} disabled={loadingEditId !== null} onClick={() => void startEdit(space)} className="flex h-9 w-9 items-center justify-center rounded-md text-[#555750] hover:bg-[#f0f0ec] disabled:opacity-50"><Pencil size={16} /></button><button type="button" disabled={togglingSpaceId === space.spaceId} title={space.status.toUpperCase() === "ACTIVE" ? "Deactivate space" : "Activate space"} aria-label={`Toggle status for ${space.name}`} onClick={() => void toggleStatus(space)} className="flex h-9 w-9 items-center justify-center rounded-md text-[#39724b] hover:bg-[#e5f0e8] disabled:opacity-50">{space.status.toUpperCase() === "ACTIVE" ? <Ban size={16} /> : <RotateCcw size={16} />}</button><button type="button" title="Delete space" aria-label={`Delete ${space.name}`} onClick={() => void handleDelete(space)} className="flex h-9 w-9 items-center justify-center rounded-md text-[#a34d42] hover:bg-[#fbefed]"><Trash2 size={16} /></button></div></td></tr>
							))}
							{!loading && displayedItems.length === 0 && <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-[#777973]">No spaces found for these filters.</td></tr>}
						</tbody>
					</table>
				</div>
				<AdminPagination page={page} pageSize={pageSize} total={result?.totalItems ?? 0} onPageChange={handlePageChange} messages={messages.common} />
			</section>

			{selectedSpace && !modalOpen && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4" onClick={() => setSelectedSpace(null)}>
					<section role="dialog" aria-modal="true" aria-labelledby="admin-space-detail-title" className="w-full max-w-lg rounded-lg border border-[#e0e0da] bg-white p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
						<div className="flex items-start justify-between gap-3">
							<div>
								<p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#777973]">{selectedSpace.spaceId}</p>
								<h2 id="admin-space-detail-title" className="mt-1 text-xl font-semibold text-[#20221f]">{selectedSpace.name}</h2>
							</div>
							<button type="button" onClick={() => setSelectedSpace(null)} aria-label="Close space details" className="flex h-8 w-8 items-center justify-center rounded-md text-[#777973] hover:bg-[#f0f0ec]"><X size={18} /></button>
						</div>
						<dl className="mt-5 divide-y divide-[#eeeeea] text-sm">
							{[
								["Provider", selectedSpace.providerBusinessName || selectedSpace.providerId],
								["Type", selectedSpace.type],
								["Status", selectedSpace.status],
								["Capacity", selectedSpace.capacity !== null ? String(selectedSpace.capacity) : "—"],
								["Address", selectedSpace.address],
								["Description", selectedSpace.description || "—"],
							].map(([label, value]) => (
								<div key={label} className="flex justify-between gap-4 py-2.5">
									<dt className="text-[#777973]">{label}</dt>
									<dd className="text-right font-medium text-[#343630]">{value}</dd>
								</div>
							))}
						</dl>
						<div className="mt-5 flex justify-end gap-2">
							<button type="button" disabled={togglingSpaceId === selectedSpace.spaceId} onClick={() => void toggleStatus(selectedSpace)} className="inline-flex h-9 items-center gap-2 rounded-md border border-[#d8d8d1] px-3 text-sm font-semibold text-[#343630] hover:bg-[#f7f7f3] disabled:opacity-50">
								{selectedSpace.status.toUpperCase() === "ACTIVE" ? "Set Inactive" : "Set Active"}
							</button>
						</div>
					</section>
				</div>
			)}

			{modalOpen && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalOpen(false); }}><section role="dialog" aria-modal="true" aria-labelledby="admin-space-form-title" className="my-auto flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl"><div className="flex shrink-0 items-center justify-between border-b border-[#e8e8e2] px-5 py-4"><h2 id="admin-space-form-title" className="text-lg font-semibold text-[#20221f]">{editingSpace ? "Edit space" : "Add space"}</h2><button type="button" onClick={() => setModalOpen(false)} aria-label="Close form" className="flex h-8 w-8 items-center justify-center rounded-md text-[#686a64] hover:bg-[#f0f0ec]"><X size={18} /></button></div><form onSubmit={handleSubmit} className="grid gap-3.5 overflow-y-auto p-5 sm:grid-cols-2">
				{error && <p role="alert" className="text-sm text-[#9c4339] sm:col-span-2">{error}</p>}
				<label className="grid gap-1.5 text-sm font-medium text-[#454741]">Provider<select required disabled={!!editingSpace} value={form.providerId} onChange={(event) => setField("providerId", event.target.value)} className={fieldClassName}><option value="" disabled>Select provider</option>{editingSpace && !providers.some((provider) => provider.providerId === editingSpace.providerId) && <option value={editingSpace.providerId}>{editingSpace.providerBusinessName || editingSpace.providerId}</option>}{providers.map((provider) => <option key={provider.providerId} value={provider.providerId}>{provider.businessName || provider.email}</option>)}</select></label>
				<label className="grid gap-1.5 text-sm font-medium text-[#454741]">Type<select required disabled={!!editingSpace} value={form.type} onChange={(event) => setField("type", event.target.value)} className={fieldClassName}><option value="STUDIO">STUDIO</option><option value="DARKROOM">DARKROOM</option></select></label>
				<label className="grid gap-1.5 text-sm font-medium text-[#454741]">Name<input required maxLength={200} value={form.name} onChange={(event) => setField("name", event.target.value)} className={fieldClassName} /></label>
				<label className="grid gap-1.5 text-sm font-medium text-[#454741]">Address<input required maxLength={500} value={form.address} onChange={(event) => setField("address", event.target.value)} className={fieldClassName} /></label>
				<label className="grid gap-1.5 text-sm font-medium text-[#454741]">Capacity<input required type="number" min="1" step="1" value={form.capacity ?? ""} onChange={(event) => setField("capacity", event.target.value === "" ? null : Number(event.target.value))} className={fieldClassName} /></label>
				<label className="grid gap-1.5 text-sm font-medium text-[#454741]">Status<select value={form.status} onChange={(event) => setField("status", event.target.value as AdminSpaceRequest["status"])} className={fieldClassName}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></label>
				<label className="grid gap-1.5 text-sm font-medium text-[#454741] sm:col-span-2">Description<textarea rows={2} maxLength={1000} value={form.description ?? ""} onChange={(event) => setField("description", event.target.value)} className="rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-sm outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15" /></label>
				<div className="flex items-center justify-end gap-2.5 border-t border-[#eeeeea] pt-4 sm:col-span-2"><button type="button" onClick={() => setModalOpen(false)} className="h-9 rounded-md border border-[#d8d8d1] bg-white px-4 text-sm font-medium text-[#454741] hover:bg-[#f7f7f3]">Cancel</button><button type="submit" disabled={saving} className="h-9 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white hover:bg-[#2f603e] disabled:opacity-60">{saving ? "Saving…" : editingSpace ? "Save changes" : "Create space"}</button></div>
				</form></section></div>}
			{pendingDeleteSpace && <ConfirmDeleteDialog title="Delete this space?" description={`“${pendingDeleteSpace.name}” will be permanently deleted. This action cannot be undone.`} confirming={deletingSpace} error={error || undefined} onCancel={() => { if (!deletingSpace) { setPendingDeleteSpace(null); setError(""); } }} onConfirm={() => void confirmDeleteSpace()} />}
		</div>
	);
}
