"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { Ban, Eye, RotateCcw, X } from "lucide-react";
import { getAdminSpaceById, listAdminSpaces, updateAdminSpaceStatus } from "@/features/admin-space/api";
import type { AdminSpace } from "@/features/admin-space/types";
import { listAdminProviders } from "@/features/admin-provider/api";
import type { AdminProvider } from "@/features/admin-provider/types";
import { AdminPagination } from "@/shared/components/AdminPagination";
import { Button, ModalActions } from "@/shared/components/Button";
import { PageHeader } from "@/shared/components/PageHeader";
import { useAdminLanguage } from "@/shared/providers/AdminLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import type { PagedResponse } from "@/types";

const pageSize = 5;
const fieldClassName = "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

function errorMessage(error: unknown, common: { requestFailed: string; cannotReach: string; somethingWrong: string }) {
	if (axios.isAxiosError(error)) {
		const data = error.response?.data as { message?: string } | undefined;
		return data?.message ?? (error.response ? common.requestFailed : common.cannotReach);
	}
	return common.somethingWrong;
}

function statusTone(status: string) {
	return status.toUpperCase() === "ACTIVE" ? "bg-[#e5f0e8] text-[#39724b]" : "bg-[#f5e4e1] text-[#a34d42]";
}

export default function AdminSpacesPage() {
	const revalidationVersion = useApiRevalidationVersion();
	const { messages } = useAdminLanguage();
	const t = messages.spaces;
	const [result, setResult] = useState<PagedResponse<AdminSpace> | null>(null);
	const [providers, setProviders] = useState<AdminProvider[]>([]);
	const [page, setPage] = useState(1);
	const [status, setStatus] = useState("");
	const [type, setType] = useState("");
	const [providerId, setProviderId] = useState("");
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [selectedSpace, setSelectedSpace] = useState<AdminSpace | null>(null);
	const [togglingSpaceId, setTogglingSpaceId] = useState<string | null>(null);

	useEffect(() => {
		let cancelled = false;
		listAdminProviders({ page: 1, pageSize: 100 })
			.then((data) => { if (!cancelled) setProviders(data.items); })
			.catch((requestError: unknown) => { if (!cancelled) setError(errorMessage(requestError, messages.common)); });
		return () => { cancelled = true; };
	}, [revalidationVersion, messages.common]);

	useEffect(() => {
		let cancelled = false;
		listAdminSpaces({ status: status || undefined, type: type || undefined, providerId: providerId || undefined, page, pageSize })
			.then((data) => { if (!cancelled) { setResult(data); setError(""); } })
			.catch((requestError: unknown) => { if (!cancelled) setError(errorMessage(requestError, messages.common)); })
			.finally(() => { if (!cancelled) setLoading(false); });
		return () => { cancelled = true; };
	}, [page, providerId, status, type, revalidationVersion, messages.common]);

	async function viewDetails(space: AdminSpace) {
		setError("");
		setSelectedSpace(space);
		try {
			setSelectedSpace(await getAdminSpaceById(space.spaceId, true));
		} catch (requestError) {
			setError(errorMessage(requestError, messages.common));
		}
	}

	async function toggleStatus(space: AdminSpace) {
		const nextStatus: "ACTIVE" | "INACTIVE" = space.status.toUpperCase() === "ACTIVE" ? "INACTIVE" : "ACTIVE";
		setTogglingSpaceId(space.spaceId);
		setError("");
		try {
			const updated = await updateAdminSpaceStatus(space.spaceId, nextStatus);
			setResult((current) =>
				current ? { ...current, items: current.items.map((item) => (item.spaceId === updated.spaceId ? updated : item)) } : current,
			);
			if (selectedSpace?.spaceId === updated.spaceId) setSelectedSpace(updated);
		} catch (requestError) {
			setError(errorMessage(requestError, messages.common));
		} finally {
			setTogglingSpaceId(null);
		}
	}

	function statusButton(space: AdminSpace, size: "sm" | "md") {
		const active = space.status.toUpperCase() === "ACTIVE";
		const iconSize = size === "sm" ? 14 : 16;
		return (
			<Button
				type="button"
				size={size}
				variant={active ? "dangerOutline" : "primary"}
				disabled={togglingSpaceId === space.spaceId}
				onClick={() => void toggleStatus(space)}
			>
				{active ? <Ban size={iconSize} /> : <RotateCcw size={iconSize} />}
				{active ? t.actions.suspend : t.actions.activate}
			</Button>
		);
	}

	const items = result?.items ?? [];

	return (
		<div className="mx-auto max-w-375">
			<PageHeader
				eyebrow={messages.common.adminWorkspace}
				title={t.title}
				description={t.description}
			/>
			<div className="mt-5 grid gap-2 sm:grid-cols-3 lg:max-w-3xl">
				<select aria-label={t.typeFilter} value={type} onChange={(event) => { setLoading(true); setType(event.target.value); setPage(1); }} className={fieldClassName}>
					<option value="">{t.allTypes}</option><option value="STUDIO">{t.types.STUDIO}</option><option value="DARKROOM">{t.types.DARKROOM}</option>
				</select>
				<select aria-label={t.statusFilter} value={status} onChange={(event) => { setLoading(true); setStatus(event.target.value); setPage(1); }} className={fieldClassName}>
					<option value="">{t.allStatuses}</option><option value="ACTIVE">{t.statuses.ACTIVE}</option><option value="INACTIVE">{t.statuses.INACTIVE}</option>
				</select>
				<select aria-label={t.providerFilter} value={providerId} onChange={(event) => { setLoading(true); setProviderId(event.target.value); setPage(1); }} className={fieldClassName}>
					<option value="">{t.allProviders}</option>
					{providers.map((provider) => <option key={provider.providerId} value={provider.providerId}>{provider.businessName || provider.email}</option>)}
				</select>
			</div>
			{error && <p role="alert" className="mt-4 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-4 py-3 text-sm text-[#9c4339]">{error}</p>}
			<section className="mt-4 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
				<div className="flex items-center justify-between gap-3 border-b border-[#e8e8e2] px-4 py-3 sm:px-5">
					<h2 className="text-sm font-semibold text-[#20221f]">{t.listings}</h2>
					<span className="text-xs text-[#64665f]">{t.total.replace("{count}", String(result?.totalItems ?? 0))}</span>
				</div>
				<div className="overflow-x-auto">
					<table className="w-full min-w-200 border-collapse text-left">
						<thead className="bg-[#f8f8f5] text-xs font-semibold uppercase text-[#64665f]">
							<tr>
								<th className="px-5 py-3">{t.columns.space}</th><th className="px-4 py-3">{t.columns.provider}</th><th className="px-4 py-3">{t.columns.type}</th>
								<th className="px-4 py-3">{t.columns.capacity}</th><th className="px-4 py-3">{t.columns.status}</th><th className="px-5 py-3 text-right">{t.columns.actions}</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-[#eeeeea]">
							{loading ? (
								<tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-[#64665f]">{t.loading}</td></tr>
							) : items.map((space) => (
								<tr key={space.spaceId} className="hover:bg-[#fcfcfa]">
									<td className="max-w-64 px-5 py-3.5">
										<p className="truncate text-sm font-semibold text-[#292b27]">{space.name}</p>
										<p className="mt-0.5 truncate text-xs text-[#64665f]">{space.address}</p>
									</td>
									<td className="px-4 py-3.5 text-sm text-[#4c4e48]">{space.providerBusinessName || space.providerId}</td>
									<td className="px-4 py-3.5 text-sm text-[#686a64]">{t.types[space.type.toUpperCase() as keyof typeof t.types] ?? space.type}</td>
									<td className="px-4 py-3.5 text-sm text-[#686a64]">{space.capacity ?? "—"}</td>
									<td className="px-4 py-3.5"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone(space.status)}`}>{t.statuses[space.status.toUpperCase() as keyof typeof t.statuses] ?? space.status}</span></td>
									<td className="px-5 py-3.5">
										<div className="flex justify-end gap-2">
											<Button type="button" size="sm" variant="secondary" onClick={() => void viewDetails(space)}><Eye size={14} />{t.actions.view}</Button>
											{statusButton(space, "sm")}
										</div>
									</td>
								</tr>
							))}
							{!loading && items.length === 0 && <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-[#64665f]">{t.noMatches}</td></tr>}
						</tbody>
					</table>
				</div>
				<AdminPagination page={page} pageSize={pageSize} total={result?.totalItems ?? 0} onPageChange={(nextPage) => { setLoading(true); setPage(nextPage); }} messages={messages.common} />
			</section>

			{selectedSpace && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4" onClick={() => setSelectedSpace(null)}>
					<section role="dialog" aria-modal="true" aria-labelledby="admin-space-detail-title" className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl" onClick={(event) => event.stopPropagation()}>
						<header className="flex items-start justify-between gap-4 border-b border-[#e8e8e2] px-5 py-4">
							<h2 id="admin-space-detail-title" className="text-xl font-semibold text-[#20221f]">{selectedSpace.name}</h2>
							<button type="button" onClick={() => setSelectedSpace(null)} aria-label={t.closeDetails} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]"><X size={18} /></button>
						</header>
						<div className="flex-1 overflow-y-auto px-5 py-4">
							<dl className="divide-y divide-[#eeeeea] text-sm">
								{[
									[t.details.provider, selectedSpace.providerBusinessName || selectedSpace.providerId],
									[t.details.type, t.types[selectedSpace.type.toUpperCase() as keyof typeof t.types] ?? selectedSpace.type],
									[t.details.status, t.statuses[selectedSpace.status.toUpperCase() as keyof typeof t.statuses] ?? selectedSpace.status],
									[t.details.capacity, selectedSpace.capacity !== null ? String(selectedSpace.capacity) : "—"],
									[t.details.address, selectedSpace.address],
									[t.details.description, selectedSpace.description || "—"],
								].map(([label, value]) => (
									<div key={label} className="flex justify-between gap-4 py-2.5">
										<dt className="text-[#64665f]">{label}</dt>
										<dd className="text-right font-medium text-[#343630]">{value}</dd>
									</div>
								))}
							</dl>
						</div>
						<ModalActions className="px-5 py-4">
							<Button type="button" variant="secondary" onClick={() => setSelectedSpace(null)}>{t.close}</Button>
							{statusButton(selectedSpace, "md")}
						</ModalActions>
					</section>
				</div>
			)}
		</div>
	);
}

