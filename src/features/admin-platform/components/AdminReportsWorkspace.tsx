"use client";

import { useEffect, useState, type FormEvent } from "react";
import axios from "axios";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { AdminPagination } from "@/shared/components/AdminPagination";
import { Button, ModalActions } from "@/shared/components/Button";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { PageHeader } from "@/shared/components/PageHeader";
import { useAdminLanguage } from "@/shared/providers/AdminLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import type { PagedResponse } from "@/types";
import {
	deleteAdminConfiguration,
	getAdminAiOverview,
	getAdminSystemReport,
	listAdminConfigurations,
	listAdminRestorationJobs,
	upsertAdminConfiguration,
} from "@/features/admin-platform/api";
import type {
	AdminAiOverview,
	AdminConfigGroup,
	AdminConfiguration,
	AdminPhotoRestorationJob,
	AdminSystemReport,
} from "@/features/admin-platform/types";

type Tab = "report" | "ai" | "config";
const pageSize = 10;
const fieldClass =
	"h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

const CONFIG_GROUPS: AdminConfigGroup[] = ["GENERAL", "BOOKING", "PAYMENT", "AI", "NOTIFICATION"];

function errorMessage(error: unknown) {
	if (axios.isAxiosError(error)) {
		const data = error.response?.data as { message?: string } | undefined;
		return data?.message ?? (error.response ? "Request failed." : "Cannot reach the backend.");
	}
	return "Something went wrong.";
}

function money(amount: number) {
	return `${new Intl.NumberFormat("vi-VN").format(Math.round(amount))} VND`;
}

export type AdminReportsMode = "all" | "report" | "ai";

export function AdminReportsWorkspace({ mode = "all" }: { mode?: AdminReportsMode }) {
	const { messages } = useAdminLanguage();
	const rev = useApiRevalidationVersion();
	const [tab, setTab] = useState<Tab>(mode === "ai" ? "ai" : "report");
	const [error, setError] = useState("");

	// Report state
	const [fromDate, setFromDate] = useState("");
	const [toDate, setToDate] = useState("");
	const [appliedRange, setAppliedRange] = useState<{ fromDate?: string; toDate?: string }>({});
	const [reportLoading, setReportLoading] = useState(true);
	const [report, setReport] = useState<AdminSystemReport | null>(null);

	// AI state
	const [aiLoading, setAiLoading] = useState(false);
	const [aiOverview, setAiOverview] = useState<AdminAiOverview | null>(null);
	const [jobStatus, setJobStatus] = useState("");
	const [jobType, setJobType] = useState("");
	const [jobPage, setJobPage] = useState(1);
	const [jobs, setJobs] = useState<PagedResponse<AdminPhotoRestorationJob> | null>(null);

	// Config state
	const [configGroupFilter, setConfigGroupFilter] = useState(mode === "ai" ? "AI" : "");
	const [configLoading, setConfigLoading] = useState(false);
	const [configs, setConfigs] = useState<AdminConfiguration[]>([]);
	const [configModal, setConfigModal] = useState<"create" | "edit" | null>(null);
	const [configForm, setConfigForm] = useState({
		configKey: "",
		configGroup: "GENERAL" as AdminConfigGroup,
		configValueJson: "{}",
		description: "",
	});
	const [configFormError, setConfigFormError] = useState("");
	const [configSaving, setConfigSaving] = useState(false);
	const [deletingConfig, setDeletingConfig] = useState<AdminConfiguration | null>(null);

	useEffect(() => {
		if (tab !== "report") return;
		let cancelled = false;
		getAdminSystemReport(appliedRange)
			.then((data) => {
				if (!cancelled) {
					setReport(data);
					setError("");
				}
			})
			.catch((e) => {
				if (!cancelled) setError(errorMessage(e));
			})
			.finally(() => {
				if (!cancelled) setReportLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [tab, appliedRange, rev]);

	useEffect(() => {
		if (tab !== "ai") return;
		let cancelled = false;
		Promise.all([
			getAdminAiOverview(),
			listAdminRestorationJobs({
				status: jobStatus || undefined,
				enhancementType: jobType.trim() || undefined,
				page: jobPage,
				pageSize,
			}),
		])
			.then(([ov, jb]) => {
				if (!cancelled) {
					setAiOverview(ov);
					setJobs(jb);
					setError("");
				}
			})
			.catch((e) => {
				if (!cancelled) setError(errorMessage(e));
			})
			.finally(() => {
				if (!cancelled) setAiLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [tab, jobStatus, jobType, jobPage, rev]);

	useEffect(() => {
		if (tab !== "config") return;
		let cancelled = false;
		listAdminConfigurations({ configGroup: configGroupFilter || undefined })
			.then((data) => {
				if (!cancelled) {
					setConfigs(data);
					setError("");
				}
			})
			.catch((e) => {
				if (!cancelled) setError(errorMessage(e));
			})
			.finally(() => {
				if (!cancelled) setConfigLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [tab, configGroupFilter, rev]);

	function applyDateRange(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const hasFrom = Boolean(fromDate);
		const hasTo = Boolean(toDate);
		if (hasFrom !== hasTo) {
			setError("Provide both fromDate and toDate, or clear both to report the last 30 days.");
			return;
		}
		if (hasFrom && hasTo) {
			if (toDate < fromDate) {
				setError("toDate cannot be earlier than fromDate.");
				return;
			}
			const diffDays = Math.round(
				(new Date(`${toDate}T00:00:00Z`).getTime() - new Date(`${fromDate}T00:00:00Z`).getTime()) / 86_400_000,
			);
			if (diffDays > 366) {
				setError("Date range cannot exceed 366 days.");
				return;
			}
		}
		setError("");
		setAppliedRange(hasFrom && hasTo ? { fromDate, toDate } : {});
	}

	function openCreateConfig() {
		setConfigForm({
			configKey: "",
			configGroup: "GENERAL",
			configValueJson: "{}",
			description: "",
		});
		setConfigFormError("");
		setConfigModal("create");
	}

	function openEditConfig(cfg: AdminConfiguration) {
		setConfigForm({
			configKey: cfg.configKey,
			configGroup: (CONFIG_GROUPS.includes(cfg.configGroup as AdminConfigGroup)
				? cfg.configGroup
				: "GENERAL") as AdminConfigGroup,
			configValueJson: JSON.stringify(cfg.configValue, null, 2),
			description: cfg.description ?? "",
		});
		setConfigFormError("");
		setConfigModal("edit");
	}

	async function handleSaveConfig(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const key = configForm.configKey.trim();
		if (!key || key.length > 100 || /\s/.test(key)) {
			setConfigFormError("Config key must be 1–100 characters without spaces.");
			return;
		}
		const desc = configForm.description.trim();
		if (desc.length > 500) {
			setConfigFormError("Description must be at most 500 characters.");
			return;
		}
		let parsedValue: unknown;
		try {
			parsedValue = JSON.parse(configForm.configValueJson);
		} catch {
			setConfigFormError("Config value must be valid JSON (e.g. true, 100, \"text\", or {\"key\":\"value\"}).");
			return;
		}
		if (parsedValue === null || parsedValue === undefined) {
			setConfigFormError("Config value must be a non-null JSON value.");
			return;
		}

		setConfigSaving(true);
		setConfigFormError("");
		try {
			await upsertAdminConfiguration(key, {
				configGroup: configForm.configGroup,
				configValue: parsedValue,
				description: desc || null,
			});
			setConfigModal(null);
			setConfigs(await listAdminConfigurations({ configGroup: configGroupFilter || undefined }));
		} catch (e) {
			setConfigFormError(errorMessage(e));
		} finally {
			setConfigSaving(false);
		}
	}

	async function confirmDeleteConfig() {
		if (!deletingConfig) return;
		setConfigSaving(true);
		setError("");
		try {
			await deleteAdminConfiguration(deletingConfig.configKey);
			setDeletingConfig(null);
			setConfigs(await listAdminConfigurations({ configGroup: configGroupFilter || undefined }));
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setConfigSaving(false);
		}
	}

	return (
		<div className="mx-auto max-w-375">
			<div className="flex flex-wrap items-start justify-between gap-4">
				<PageHeader
					eyebrow={messages.common.adminWorkspace}
					title={mode === "ai" ? messages.nav.aiManagement : mode === "report" ? messages.nav.reports : "Reports, AI & System Config"}
					description={mode === "ai" ? "Monitor Gemini AI chat & photo restoration jobs and manage AI configurations." : "Monitor system-wide reports and platform configurations."}
				/>
				{tab === "config" && (
					<button
						type="button"
						onClick={openCreateConfig}
						className="inline-flex h-10 items-center gap-2 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white hover:bg-[#2f603e]"
					>
						<Plus size={16} />
						Add config
					</button>
				)}
			</div>

			<div className="mt-5 flex flex-wrap gap-2 border-b border-[#e5e5df] pb-3">
				{(
					[
						...(mode !== "ai" ? ([["report", "System Report"]] as const) : []),
						...(mode !== "report" ? ([["ai", "AI Services"]] as const) : []),
						["config", mode === "ai" ? "AI & System Config" : "System Configurations"],
					] as const
				).map(([key, label]) => (
					<button
						key={key}
						type="button"
						onClick={() => {
							setTab(key);
							setError("");
						}}
						className={`rounded-md px-3.5 py-2 text-sm font-semibold transition-colors ${
							tab === key
								? "bg-[#20221f] text-white"
								: "border border-[#e0e0da] bg-white text-[#555750] hover:bg-[#f7f7f3]"
						}`}
					>
						{label}
					</button>
				))}
			</div>

			{error && (
				<p role="alert" className="mt-4 rounded-md border border-[#f0d3cf] bg-[#fdf1ef] px-4 py-3 text-sm text-[#7d372f]">
					{error}
				</p>
			)}

			{tab === "report" && (
				<div className="mt-5 space-y-5">
					<form
						onSubmit={applyDateRange}
						className="flex flex-wrap items-end gap-3 rounded-lg border border-[#e0e0da] bg-white p-4"
					>
						<label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
							From date
							<input
								type="date"
								value={fromDate}
								onChange={(e) => setFromDate(e.target.value)}
								className={fieldClass}
							/>
						</label>
						<label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
							To date
							<input
								type="date"
								value={toDate}
								onChange={(e) => setToDate(e.target.value)}
								className={fieldClass}
							/>
						</label>
						<button
							type="submit"
							className="h-10 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white hover:bg-[#2f603e]"
						>
							Apply range
						</button>
						{(fromDate || toDate) && (
							<button
								type="button"
								onClick={() => {
									setFromDate("");
									setToDate("");
									setAppliedRange({});
									setError("");
								}}
								className="h-10 rounded-md border border-[#d8d8d1] px-4 text-sm font-semibold text-[#454741]"
							>
								Last 30 days
							</button>
						)}
					</form>

					{reportLoading && <p className="text-sm text-[#64665f]">Loading system report…</p>}
					{!reportLoading && report && (
						<>
							<section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
								{[
									["Net Payment Volume", money(report.netPaymentVolume), `Gross ${money(report.grossPaymentVolume)}`],
									["Refunded Volume", money(report.refundedVolume), `${report.totalOrdersInPeriod} orders in period`],
									["Active Users", String(report.totalActiveUsers), `+${report.newUsersCount} new in period`],
									["Open Disputes", String(report.openDisputesCount), `${report.resolvedDisputesInPeriod} resolved in period`],
									["Active Studios", String(report.activeStudios), `${report.activeDarkrooms} active darkrooms`],
									["Active Equipment", String(report.activeEquipmentItems), `${report.openDamageReportsCount} damage reports`],
									["Community Posts", String(report.communityPostsInPeriod), `${report.articlesPublishedInPeriod} articles published`],
									["Workshops", String(report.workshopsInPeriod), "In selected period"],
								].map(([label, value, sub]) => (
									<article key={label} className="rounded-lg border border-[#e0e0da] bg-white p-4">
										<p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">{label}</p>
										<p className="mt-2 text-2xl font-semibold text-[#20221f]">{value}</p>
										<p className="mt-1 text-xs text-[#64665f]">{sub}</p>
									</article>
								))}
							</section>

							<section className="overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
								<div className="border-b border-[#e8e8e2] px-5 py-3.5">
									<h2 className="text-base font-semibold text-[#20221f]">Top Providers in Period</h2>
								</div>
								<div className="overflow-x-auto">
									<table className="w-full border-collapse text-left text-sm">
										<thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
											<tr>
												<th className="px-5 py-3">Provider</th>
												<th className="px-4 py-3">Orders</th>
												<th className="px-5 py-3 text-right">Successful Revenue</th>
											</tr>
										</thead>
										<tbody className="divide-y divide-[#eeeeea]">
											{report.topProviders.map((prov) => (
												<tr key={prov.providerId}>
													<td className="px-5 py-3 font-medium text-[#20221f]">{prov.businessName}</td>
													<td className="px-4 py-3 text-[#4c4e48]">{prov.orderCount}</td>
													<td className="px-5 py-3 text-right font-semibold text-[#39724b]">
														{money(prov.successfulRevenue)}
													</td>
												</tr>
											))}
											{report.topProviders.length === 0 && (
												<tr>
													<td colSpan={3} className="px-5 py-8 text-center text-[#64665f]">
														No provider revenue recorded in this period.
													</td>
												</tr>
											)}
										</tbody>
									</table>
								</div>
							</section>
						</>
					)}
				</div>
			)}

			{tab === "ai" && (
				<div className="mt-5 space-y-5">
					{aiOverview && (
						<section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
							{[
								["Gemini Status", aiOverview.geminiApiKeyConfigured ? "Configured" : "Not configured", aiOverview.activeGeminiModel],
								["Chat Sessions", String(aiOverview.totalChatSessions), `${aiOverview.totalChatMessages} messages`],
								["Restoration Jobs", String(aiOverview.totalRestorationJobs), `${aiOverview.completedRestorationJobs} completed`],
								[
									"Avg Processing",
									aiOverview.averageRestorationMs != null ? `${Math.round(aiOverview.averageRestorationMs)} ms` : "—",
									`${aiOverview.pendingRestorationJobs} pending · ${aiOverview.failedRestorationJobs} failed`,
								],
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
						<div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:flex-row sm:items-center sm:justify-between">
							<p className="text-sm font-semibold text-[#20221f]">{jobs?.totalItems ?? 0} restoration jobs</p>
							<div className="grid gap-2 sm:grid-cols-2">
								<input
									value={jobType}
									onChange={(e) => {
										setJobType(e.target.value);
										setJobPage(1);
									}}
									placeholder="Enhancement type…"
									className={fieldClass}
								/>
								<select
									value={jobStatus}
									onChange={(e) => {
										setJobStatus(e.target.value);
										setJobPage(1);
									}}
									className={fieldClass}
								>
									<option value="">All statuses</option>
									<option value="PENDING">PENDING</option>
									<option value="PROCESSING">PROCESSING</option>
									<option value="COMPLETED">COMPLETED</option>
									<option value="FAILED">FAILED</option>
								</select>
							</div>
						</div>
						<div className="overflow-x-auto">
							<table className="w-full min-w-200 border-collapse text-left text-sm">
								<thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
									<tr>
										<th className="px-5 py-3">User</th>
										<th className="px-4 py-3">Enhancement</th>
										<th className="px-4 py-3">Status</th>
										<th className="px-4 py-3">Duration</th>
										<th className="px-5 py-3 text-right">Created</th>
									</tr>
								</thead>
								<tbody className="divide-y divide-[#eeeeea]">
									{aiLoading && (
										<tr>
											<td colSpan={5} className="px-5 py-10 text-center text-[#64665f]">
												Loading…
											</td>
										</tr>
									)}
									{!aiLoading &&
										(jobs?.items ?? []).map((job) => (
											<tr key={job.jobId}>
												<td className="px-5 py-3 font-medium text-[#20221f]">{job.userName}</td>
												<td className="px-4 py-3 text-[#4c4e48]">{job.enhancementType}</td>
												<td className="px-4 py-3 text-xs font-semibold">{job.status}</td>
												<td className="px-4 py-3 text-xs text-[#686a64]">
													{job.processingTimeMs != null ? `${job.processingTimeMs} ms` : "—"}
												</td>
												<td className="px-5 py-3 text-right text-xs text-[#686a64]">
													{new Date(job.createdAt).toLocaleString()}
												</td>
											</tr>
										))}
									{!aiLoading && (jobs?.items.length ?? 0) === 0 && (
										<tr>
											<td colSpan={5} className="px-5 py-10 text-center text-[#64665f]">
												No restoration jobs found.
											</td>
										</tr>
									)}
								</tbody>
							</table>
						</div>
						<AdminPagination
							page={jobPage}
							pageSize={pageSize}
							total={jobs?.totalItems ?? 0}
							onPageChange={setJobPage}
							messages={messages.common}
						/>
					</section>
				</div>
			)}

			{tab === "config" && (
				<section className="mt-5 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
					<div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:flex-row sm:items-center sm:justify-between">
						<p className="text-sm font-semibold text-[#20221f]">{configs.length} configurations</p>
						<select
							value={configGroupFilter}
							onChange={(e) => setConfigGroupFilter(e.target.value)}
							className={`${fieldClass} sm:w-56`}
						>
							<option value="">All groups</option>
							{CONFIG_GROUPS.map((g) => (
								<option key={g} value={g}>
									{g}
								</option>
							))}
						</select>
					</div>
					<div className="overflow-x-auto">
						<table className="w-full min-w-200 border-collapse text-left text-sm">
							<thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
								<tr>
									<th className="px-5 py-3">Key</th>
									<th className="px-4 py-3">Group</th>
									<th className="px-4 py-3">Value (JSON)</th>
									<th className="px-5 py-3 text-right">Actions</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-[#eeeeea]">
								{configLoading && (
									<tr>
										<td colSpan={4} className="px-5 py-10 text-center text-[#64665f]">
											Loading…
										</td>
									</tr>
								)}
								{!configLoading &&
									configs.map((cfg) => (
										<tr key={cfg.configKey} className="hover:bg-[#fcfcfa]">
											<td className="px-5 py-3.5">
												<p className="font-mono text-xs font-semibold text-[#20221f]">{cfg.configKey}</p>
												{cfg.description && <p className="mt-0.5 text-xs text-[#64665f]">{cfg.description}</p>}
											</td>
											<td className="px-4 py-3.5 text-xs font-medium text-[#555750]">{cfg.configGroup}</td>
											<td className="max-w-md px-4 py-3.5 font-mono text-xs text-[#4c4e48]">
												{JSON.stringify(cfg.configValue)}
											</td>
											<td className="px-5 py-3.5">
												<div className="flex justify-end gap-2">
													<Button type="button" size="sm" variant="secondary" onClick={() => openEditConfig(cfg)}>
														<Pencil size={14} />
														Edit
													</Button>
													<Button type="button" size="sm" variant="dangerOutline" onClick={() => setDeletingConfig(cfg)}>
														<Trash2 size={14} />
														Delete
													</Button>
												</div>
											</td>
										</tr>
									))}
								{!configLoading && configs.length === 0 && (
									<tr>
										<td colSpan={4} className="px-5 py-10 text-center text-[#64665f]">
											No configurations found.
										</td>
									</tr>
								)}
							</tbody>
						</table>
					</div>
				</section>
			)}

			{configModal && (
				<div
					className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4"
					onClick={() => {
						if (!configSaving) setConfigModal(null);
					}}
				>
					<section
						role="dialog"
						aria-modal="true"
						className="w-full max-w-lg rounded-lg border border-[#e0e0da] bg-white p-6 shadow-xl"
						onClick={(e) => e.stopPropagation()}
					>
						<div className="flex items-center justify-between">
							<h2 className="text-lg font-semibold text-[#20221f]">
								{configModal === "create" ? "Add system configuration" : "Edit system configuration"}
							</h2>
							<button
								type="button"
								onClick={() => setConfigModal(null)}
								aria-label={messages.common.close}
								className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]"
							>
								<X size={18} />
							</button>
						</div>
						<form onSubmit={handleSaveConfig} className="mt-4 space-y-3.5">
							{configModal === "create" && (
								<div>
									<p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">Quick presets</p>
									<div className="mt-1.5 flex flex-wrap gap-1.5">
										{[
											{ label: "Deposit %", key: "booking.deposit_percent", group: "BOOKING" as AdminConfigGroup, val: "30", desc: "Default booking deposit percentage" },
											{ label: "AI Model", key: "ai.default_model", group: "AI" as AdminConfigGroup, val: "\"gemini-2.5-flash\"", desc: "Active Gemini model name" },
											{ label: "Email Alerts", key: "notification.email_enabled", group: "NOTIFICATION" as AdminConfigGroup, val: "true", desc: "Enable system notification emails" },
										].map((preset) => (
											<button
												key={preset.key}
												type="button"
												onClick={() =>
													setConfigForm({
														configKey: preset.key,
														configGroup: preset.group,
														configValueJson: preset.val,
														description: preset.desc,
													})
												}
												className="rounded-full border border-[#d8d8d1] bg-[#f8f8f5] px-3 py-1 text-xs font-medium text-[#343630] hover:border-[#39724b] hover:text-[#39724b]"
											>
												{preset.label}
											</button>
										))}
									</div>
								</div>
							)}
							<label className="grid gap-1 text-sm font-medium text-[#454741]">
								Config Key (1–100 chars, no spaces)
								<input
									required
									disabled={configModal === "edit"}
									maxLength={100}
									pattern="[^\s]+"
									value={configForm.configKey}
									onChange={(e) => setConfigForm((c) => ({ ...c, configKey: e.target.value }))}
									placeholder="e.g. booking.deposit_percent"
									className={`${fieldClass} font-mono disabled:bg-[#f5f5f1]`}
								/>
							</label>
							<label className="grid gap-1 text-sm font-medium text-[#454741]">
								Config Group
								<select
									value={configForm.configGroup}
									onChange={(e) =>
										setConfigForm((c) => ({ ...c, configGroup: e.target.value as AdminConfigGroup }))
									}
									className={fieldClass}
								>
									{CONFIG_GROUPS.map((g) => (
										<option key={g} value={g}>
											{g}
										</option>
									))}
								</select>
							</label>
							<label className="grid gap-1 text-sm font-medium text-[#454741]">
								Config Value (Valid non-null JSON)
								<textarea
									required
									rows={4}
									value={configForm.configValueJson}
									onChange={(e) => setConfigForm((c) => ({ ...c, configValueJson: e.target.value }))}
									className="w-full rounded-md border border-[#d8d8d1] bg-white px-3 py-2 font-mono text-xs text-[#343630] outline-none focus:border-[#39724b]"
								/>
							</label>
							<label className="grid gap-1 text-sm font-medium text-[#454741]">
								Description (optional, max 500 chars)
								<input
									maxLength={500}
									value={configForm.description}
									onChange={(e) => setConfigForm((c) => ({ ...c, description: e.target.value }))}
									className={fieldClass}
								/>
							</label>
							{configFormError && (
								<p role="alert" className="rounded-md bg-[#fdf1ef] px-3 py-2 text-xs text-[#7d372f]">
									{configFormError}
								</p>
							)}
							<ModalActions>
								<Button type="button" variant="secondary" onClick={() => setConfigModal(null)}>
									Cancel
								</Button>
								<Button type="submit" variant="primary" disabled={configSaving}>
									{configSaving ? "Saving…" : "Save"}
								</Button>
							</ModalActions>
						</form>
					</section>
				</div>
			)}

			{deletingConfig && (
				<ConfirmDeleteDialog
					title="Delete this configuration?"
					description={`Key “${deletingConfig.configKey}” will be permanently removed.`}
					confirming={configSaving}
					onCancel={() => setDeletingConfig(null)}
					onConfirm={() => void confirmDeleteConfig()}
				/>
			)}
		</div>
	);
}
