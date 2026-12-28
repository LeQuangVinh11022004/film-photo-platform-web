"use client";

import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import axios from "axios";
import {
	BadgeDollarSign,
	CalendarDays,
	Pencil,
	Plus,
	Repeat,
	Sparkles,
	Trash2,
	X,
} from "lucide-react";
import { PageHeader } from "@/shared/components/PageHeader";
import { Button, ModalActions } from "@/shared/components/Button";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import { listMyProviderSpaces } from "@/features/provider-space/api";
import type { ProviderSpace } from "@/features/provider-space";
import {
	createMyProviderSpacePricingRule,
	deleteMyProviderSpacePricingRule,
	listMyProviderSpacePricingRules,
	updateMyProviderSpacePricingRule,
	type ProviderPricingAdjustmentType,
	type ProviderPricingRule,
	type ProviderPricingRuleRequest,
	type ProviderPricingRuleType,
} from "@/features/provider-pricing";

const fieldClass =
	"h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

const ISO_WEEKDAYS: Array<{ day: number; shortEn: string; shortVi: string }> = [
	{ day: 1, shortEn: "Mon", shortVi: "T2" },
	{ day: 2, shortEn: "Tue", shortVi: "T3" },
	{ day: 3, shortEn: "Wed", shortVi: "T4" },
	{ day: 4, shortEn: "Thu", shortVi: "T5" },
	{ day: 5, shortEn: "Fri", shortVi: "T6" },
	{ day: 6, shortEn: "Sat", shortVi: "T7" },
	{ day: 7, shortEn: "Sun", shortVi: "CN" },
];

type RulePreset = {
	labelEn: string;
	labelVi: string;
	name: string;
	ruleType: ProviderPricingRuleType;
	daysOfWeek: number[];
	specificDate: string;
	adjustmentType: ProviderPricingAdjustmentType;
	adjustmentValue: string;
	priority: string;
};

const QUICK_PRESETS: RulePreset[] = [
	{
		labelEn: "Weekend Peak (+20%)",
		labelVi: "Cuối tuần cao điểm (+20%)",
		name: "Weekend Peak Studio & Darkroom Rate",
		ruleType: "RECURRING_WEEKLY",
		daysOfWeek: [6, 7],
		specificDate: "",
		adjustmentType: "PERCENTAGE",
		adjustmentValue: "20",
		priority: "10",
	},
	{
		labelEn: "Midweek Analog Off-Peak (-15%)",
		labelVi: "Ưu đãi giữa tuần (-15%)",
		name: "Midweek Film Developing Off-Peak Discount",
		ruleType: "RECURRING_WEEKLY",
		daysOfWeek: [2, 3, 4],
		specificDate: "",
		adjustmentType: "PERCENTAGE",
		adjustmentValue: "-15",
		priority: "5",
	},
	{
		labelEn: "Lunar New Year (+30%)",
		labelVi: "Tết Nguyên Đán (+30%)",
		name: "Lunar New Year Holiday Rate",
		ruleType: "SPECIFIC_DATE",
		daysOfWeek: [],
		specificDate: "2027-02-06",
		adjustmentType: "PERCENTAGE",
		adjustmentValue: "30",
		priority: "100",
	},
	{
		labelEn: "National Day 02/09 (+20%)",
		labelVi: "Quốc khánh 02/09 (+20%)",
		name: "Vietnam National Day Holiday Rate",
		ruleType: "SPECIFIC_DATE",
		daysOfWeek: [],
		specificDate: "2027-09-02",
		adjustmentType: "PERCENTAGE",
		adjustmentValue: "20",
		priority: "90",
	},
];

function describeError(error: unknown) {
	if (axios.isAxiosError(error)) {
		const data = error.response?.data as { message?: string; detail?: string } | undefined;
		if (data?.message || data?.detail) return data.message ?? data.detail!;
		if (error.response?.status === 500) {
			return "Server failed to save the pricing rule (HTTP 500). If you set Season Starts/Ends dates on a Recurring Weekly rule, try leaving them empty in case the database constraint migration has not been applied yet.";
		}
		return "Could not complete pricing rule request.";
	}
	return error instanceof Error ? error.message : "Something went wrong.";
}

function formatVnd(amount: number | null | undefined) {
	return `${Math.round(amount ?? 0).toLocaleString("vi-VN")} VND`;
}

function computeEffectiveHourlyRate(
	baseRateInput: number | null | undefined,
	adjustmentType: string,
	adjustmentValue: number,
) {
	const baseRate = baseRateInput ?? 0;
	const t = adjustmentType.toUpperCase();
	if (t === "PERCENTAGE") return Math.max(0, baseRate * (1 + adjustmentValue / 100));
	if (t === "FIXED_AMOUNT") return Math.max(0, baseRate + adjustmentValue);
	if (t === "OVERRIDE_RATE") return Math.max(0, adjustmentValue);
	return baseRate;
}

function formatAdjustmentBadge(adjustmentType: string, value: number) {
	const t = adjustmentType.toUpperCase();
	if (t === "PERCENTAGE") {
		return `${value >= 0 ? "+" : ""}${value}%`;
	}
	if (t === "FIXED_AMOUNT") {
		return `${value >= 0 ? "+" : ""}${formatVnd(value)}/h`;
	}
	return `${formatVnd(value)}/h (override)`;
}

function ProviderPricingPoliciesContent() {
	const revalidationVersion = useApiRevalidationVersion();
	const searchParams = useSearchParams();
	const requestedSpaceId = searchParams.get("spaceId") ?? "";
	const { locale, messages } = useProviderLanguage();
	const isVi = locale === "vi";

	const [spaces, setSpaces] = useState<ProviderSpace[]>([]);
	const [spacesLoading, setSpacesLoading] = useState(true);
	const [selectedSpaceId, setSelectedSpaceId] = useState("");
	const [rules, setRules] = useState<ProviderPricingRule[]>([]);
	const [rulesLoading, setRulesLoading] = useState(false);
	const [error, setError] = useState("");

	// Create / Edit modal state
	const [modalOpen, setModalOpen] = useState(false);
	const [editingRule, setEditingRule] = useState<ProviderPricingRule | null>(null);
	const [name, setName] = useState("");
	const [ruleType, setRuleType] = useState<ProviderPricingRuleType>("RECURRING_WEEKLY");
	const [daysOfWeek, setDaysOfWeek] = useState<number[]>([6, 7]);
	const [specificDate, setSpecificDate] = useState("");
	const [startsOn, setStartsOn] = useState("");
	const [endsOn, setEndsOn] = useState("");
	const [adjustmentType, setAdjustmentType] =
		useState<ProviderPricingAdjustmentType>("PERCENTAGE");
	const [adjustmentValue, setAdjustmentValue] = useState("20");
	const [priority, setPriority] = useState("10");
	const [isActive, setIsActive] = useState(true);
	const [formError, setFormError] = useState("");
	const [saving, setSaving] = useState(false);

	const [togglingId, setTogglingId] = useState<string | null>(null);
	const [deletingRule, setDeletingRule] = useState<ProviderPricingRule | null>(null);
	const [deletingBusy, setDeletingBusy] = useState(false);

	useEffect(() => {
		let cancelled = false;
		listMyProviderSpaces({ page: 1, pageSize: 100 })
			.then((res) => {
				if (cancelled) return;
				setSpaces(res.items);
				setSelectedSpaceId((prev) => {
					const nextId =
						prev && res.items.some((s) => s.spaceId === prev)
							? prev
							: requestedSpaceId && res.items.some((s) => s.spaceId === requestedSpaceId)
								? requestedSpaceId
								: (res.items[0]?.spaceId ?? "");
					if (nextId) setRulesLoading(true);
					return nextId;
				});
			})
			.catch((err) => {
				if (!cancelled) setError(describeError(err));
			})
			.finally(() => {
				if (!cancelled) setSpacesLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [requestedSpaceId, revalidationVersion]);

	useEffect(() => {
		if (!selectedSpaceId) return;
		let cancelled = false;
		listMyProviderSpacePricingRules(selectedSpaceId)
			.then((rows) => {
				if (!cancelled) {
					setRules(rows);
					setError("");
				}
			})
			.catch((err) => {
				if (!cancelled) setError(describeError(err));
			})
			.finally(() => {
				if (!cancelled) setRulesLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [selectedSpaceId, revalidationVersion]);

	const visibleRules = useMemo(
		() => (selectedSpaceId ? rules : []),
		[rules, selectedSpaceId],
	);

	const selectedSpace = useMemo(
		() => spaces.find((s) => s.spaceId === selectedSpaceId) ?? null,
		[spaces, selectedSpaceId],
	);

	const sortedRules = useMemo(
		() =>
			[...visibleRules].sort(
				(a, b) =>
					b.priority - a.priority ||
					Number(b.ruleType === "SPECIFIC_DATE") -
						Number(a.ruleType === "SPECIFIC_DATE") ||
					a.name.localeCompare(b.name),
			),
		[visibleRules],
	);

	const activeCount = useMemo(
		() => visibleRules.filter((r) => r.isActive).length,
		[visibleRules],
	);
	const weeklyCount = useMemo(
		() => visibleRules.filter((r) => r.ruleType.toUpperCase() === "RECURRING_WEEKLY").length,
		[visibleRules],
	);
	const specificDateCount = useMemo(
		() => visibleRules.filter((r) => r.ruleType.toUpperCase() === "SPECIFIC_DATE").length,
		[visibleRules],
	);

	function openCreateModal(preset?: RulePreset) {
		setEditingRule(null);
		setName(preset?.name ?? "");
		setRuleType(preset?.ruleType ?? "RECURRING_WEEKLY");
		setDaysOfWeek(preset ? [...preset.daysOfWeek] : [6, 7]);
		setSpecificDate(preset?.specificDate ?? "");
		setStartsOn("");
		setEndsOn("");
		setAdjustmentType(preset?.adjustmentType ?? "PERCENTAGE");
		setAdjustmentValue(preset?.adjustmentValue ?? "20");
		setPriority(preset?.priority ?? "10");
		setIsActive(true);
		setFormError("");
		setModalOpen(true);
	}

	function openEditModal(rule: ProviderPricingRule) {
		setEditingRule(rule);
		setName(rule.name);
		const normalizedType: ProviderPricingRuleType =
			rule.ruleType.toUpperCase() === "SPECIFIC_DATE"
				? "SPECIFIC_DATE"
				: "RECURRING_WEEKLY";
		setRuleType(normalizedType);
		setDaysOfWeek(rule.daysOfWeek?.length ? [...rule.daysOfWeek] : []);
		setSpecificDate(rule.specificDate ?? "");
		setStartsOn(rule.startsOn ?? "");
		setEndsOn(rule.endsOn ?? "");
		const normalizedAdj = rule.adjustmentType.toUpperCase();
		setAdjustmentType(
			normalizedAdj === "FIXED_AMOUNT" || normalizedAdj === "OVERRIDE_RATE"
				? normalizedAdj
				: "PERCENTAGE",
		);
		setAdjustmentValue(String(rule.adjustmentValue));
		setPriority(String(rule.priority));
		setIsActive(rule.isActive);
		setFormError("");
		setModalOpen(true);
	}

	function toggleWeekday(day: number) {
		setDaysOfWeek((prev) =>
			prev.includes(day)
				? prev.filter((d) => d !== day)
				: [...prev, day].sort((a, b) => a - b),
		);
	}

	async function handleSaveRule(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!selectedSpaceId) return;
		setFormError("");

		const trimmedName = name.trim();
		if (!trimmedName || trimmedName.length > 150) {
			setFormError(
				isVi
					? "Tên quy tắc giá là bắt buộc (tối đa 150 ký tự)."
					: "Rule name is required (max 150 characters).",
			);
			return;
		}

		const parsedValue = Number(adjustmentValue);
		if (!Number.isFinite(parsedValue) || Math.round(parsedValue * 100) !== parsedValue * 100) {
			setFormError(
				isVi
					? "Giá trị điều chỉnh phải là số hợp lệ (tối đa 2 chữ số thập phân)."
					: "Adjustment value must be a valid number with at most 2 decimal places.",
			);
			return;
		}
		if (adjustmentType === "PERCENTAGE" && (parsedValue < -100 || parsedValue > 1000)) {
			setFormError(
				isVi
					? "Phần trăm điều chỉnh phải nằm trong khoảng -100% đến 1000%."
					: "Percentage adjustment must be between -100% and 1000%.",
			);
			return;
		}
		if (adjustmentType === "OVERRIDE_RATE" && parsedValue < 0) {
			setFormError(
				isVi
					? "Đơn giá thay thế không được nhỏ hơn 0."
					: "Override hourly rate cannot be negative.",
			);
			return;
		}

		const parsedPriority = Number(priority);
		if (!Number.isInteger(parsedPriority) || parsedPriority < 1 || parsedPriority > 1000) {
			setFormError(
				isVi
					? "Độ ưu tiên phải là số nguyên từ 1 đến 1000."
					: "Priority must be an integer from 1 to 1000.",
			);
			return;
		}

		if (ruleType === "RECURRING_WEEKLY") {
			if (daysOfWeek.length === 0) {
				setFormError(
					isVi
						? "Chọn ít nhất một ngày trong tuần cho quy tắc lặp theo tuần."
						: "Select at least one weekday for a recurring weekly rule.",
				);
				return;
			}
			if (startsOn && endsOn && startsOn > endsOn) {
				setFormError(
					isVi
						? "Ngày kết thúc không được sớm hơn ngày bắt đầu."
						: "End date cannot be earlier than start date.",
				);
				return;
			}
		} else if (!specificDate) {
			setFormError(
				isVi
					? "Vui lòng chọn ngày cụ thể cho quy tắc ngày lễ / sự kiện."
					: "Please choose a specific date for this rule.",
			);
			return;
		}

		const payload: ProviderPricingRuleRequest =
			ruleType === "RECURRING_WEEKLY"
				? {
						name: trimmedName,
						ruleType: "RECURRING_WEEKLY",
						daysOfWeek: [...new Set(daysOfWeek)].sort((a, b) => a - b),
						specificDate: null,
						startsOn: startsOn || null,
						endsOn: endsOn || null,
						adjustmentType,
						adjustmentValue: parsedValue,
						priority: parsedPriority,
						isActive,
					}
				: {
						name: trimmedName,
						ruleType: "SPECIFIC_DATE",
						daysOfWeek: [],
						specificDate,
						startsOn: null,
						endsOn: null,
						adjustmentType,
						adjustmentValue: parsedValue,
						priority: parsedPriority,
						isActive,
					};

		setSaving(true);
		try {
			if (editingRule) {
				const updated = await updateMyProviderSpacePricingRule(
					selectedSpaceId,
					editingRule.ruleId,
					payload,
				);
				setRules((cur) =>
					cur.map((r) => (r.ruleId === updated.ruleId ? updated : r)),
				);
			} else {
				const created = await createMyProviderSpacePricingRule(
					selectedSpaceId,
					payload,
				);
				setRules((cur) => [...cur, created]);
			}
			setModalOpen(false);
			setEditingRule(null);
		} catch (err) {
			setFormError(describeError(err));
		} finally {
			setSaving(false);
		}
	}

	async function handleToggleActive(rule: ProviderPricingRule) {
		if (!selectedSpaceId || togglingId) return;
		setTogglingId(rule.ruleId);
		setError("");
		try {
			const isSpecific = rule.ruleType.toUpperCase() === "SPECIFIC_DATE";
			const updated = await updateMyProviderSpacePricingRule(
				selectedSpaceId,
				rule.ruleId,
				{
					name: rule.name,
					ruleType: isSpecific ? "SPECIFIC_DATE" : "RECURRING_WEEKLY",
					daysOfWeek: isSpecific ? [] : rule.daysOfWeek,
					specificDate: isSpecific ? rule.specificDate : null,
					startsOn: isSpecific ? null : rule.startsOn,
					endsOn: isSpecific ? null : rule.endsOn,
					adjustmentType: (rule.adjustmentType.toUpperCase() as ProviderPricingAdjustmentType) || "PERCENTAGE",
					adjustmentValue: rule.adjustmentValue,
					priority: rule.priority,
					isActive: !rule.isActive,
				},
			);
			setRules((cur) =>
				cur.map((r) => (r.ruleId === updated.ruleId ? updated : r)),
			);
		} catch (err) {
			setError(describeError(err));
		} finally {
			setTogglingId(null);
		}
	}

	async function handleConfirmDelete() {
		if (!selectedSpaceId || !deletingRule) return;
		setDeletingBusy(true);
		setError("");
		try {
			await deleteMyProviderSpacePricingRule(selectedSpaceId, deletingRule.ruleId);
			setRules((cur) => cur.filter((r) => r.ruleId !== deletingRule.ruleId));
			setDeletingRule(null);
		} catch (err) {
			setError(describeError(err));
		} finally {
			setDeletingBusy(false);
		}
	}

	function renderScheduleSummary(rule: ProviderPricingRule) {
		if (rule.ruleType.toUpperCase() === "SPECIFIC_DATE") {
			return rule.specificDate || "—";
		}
		const dayLabels = (rule.daysOfWeek ?? [])
			.map((d) => {
				const found = ISO_WEEKDAYS.find((w) => w.day === d);
				return found ? (isVi ? found.shortVi : found.shortEn) : String(d);
			})
			.join(", ");
		const range =
			rule.startsOn || rule.endsOn
				? ` (${rule.startsOn || "…"} → ${rule.endsOn || "…"})`
				: "";
		return `${dayLabels || "—"}${range}`;
	}

	return (
		<div className="mx-auto max-w-375 space-y-5">
			<PageHeader
				eyebrow={messages.common.providerWorkspace}
				title={isVi ? "Chính sách giá theo mùa & ngày tuần" : "Seasonal & Weekly Space Pricing"}
				description={
					isVi
						? "Thiết lập phụ phí cuối tuần, ưu đãi thấp điểm hoặc đơn giá ngày lễ riêng cho từng Studio và Phòng tối."
						: "Configure recurring weekly rates, seasonal windows, and specific holiday pricing rules per Studio or Darkroom."
				}
			/>

			{/* Space Picker + Quick Presets */}
			<section className="rounded-xl border border-[#e0e0da] bg-white p-4 sm:p-5">
				<div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
					<label className="grid max-w-xl flex-1 gap-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
						{isVi ? "Chọn Studio hoặc Phòng tối" : "Target Studio or Darkroom"}
						<select
							disabled={spacesLoading || spaces.length === 0}
							value={selectedSpaceId}
							onChange={(e) => {
								const nextId = e.target.value;
								if (nextId) setRulesLoading(true);
								setSelectedSpaceId(nextId);
							}}
							className={`${fieldClass} font-medium normal-case`}
						>
							{spaces.length === 0 && (
								<option value="">
									{spacesLoading
										? isVi
											? "Đang tải danh sách không gian…"
											: "Loading spaces…"
										: isVi
											? "Chưa có Studio / Phòng tối nào"
											: "No studios or darkrooms yet"}
								</option>
							)}
							{spaces.map((s) => (
								<option key={s.spaceId} value={s.spaceId}>
									[{s.type}] {s.name} — {formatVnd(s.hourlyRate)}/h
								</option>
							))}
						</select>
					</label>

					<Button
						type="button"
						variant="primary"
						disabled={!selectedSpaceId}
						onClick={() => openCreateModal()}
					>
						<Plus size={16} />
						{isVi ? "Thêm quy tắc giá" : "Add pricing rule"}
					</Button>
				</div>

				{selectedSpace && (
					<div className="mt-4 border-t border-[#eeeeea] pt-3.5">
						<p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
							<Sparkles size={13} className="text-[#39724b]" />
							{isVi ? "Tạo nhanh từ mẫu gợi ý" : "Quick rule templates"}
						</p>
						<div className="flex flex-wrap gap-2">
							{QUICK_PRESETS.map((preset) => (
								<button
									key={preset.name}
									type="button"
									onClick={() => openCreateModal(preset)}
									className="rounded-full border border-[#d8d8d1] bg-[#f8f8f5] px-3 py-1.5 text-xs font-semibold text-[#343630] transition-colors hover:border-[#39724b] hover:bg-[#eef6ef] hover:text-[#2f603e]"
								>
									+ {isVi ? preset.labelVi : preset.labelEn}
								</button>
							))}
						</div>
					</div>
				)}
			</section>

			{/* Summary Cards */}
			{selectedSpace && (
				<section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
					<article className="rounded-xl border border-[#e0e0da] bg-white p-4">
						<div className="flex items-center justify-between text-xs font-medium text-[#686a64]">
							<span>{isVi ? "Đơn giá gốc theo giờ" : "Base hourly rate"}</span>
							<BadgeDollarSign size={17} className="text-[#39724b]" />
						</div>
						<p className="mt-2 text-2xl font-semibold text-[#20221f]">
							{formatVnd(selectedSpace.hourlyRate)}
						</p>
						<p className="mt-1 text-xs text-[#64665f]">{selectedSpace.name}</p>
					</article>

					<article className="rounded-xl border border-[#e0e0da] bg-white p-4">
						<div className="flex items-center justify-between text-xs font-medium text-[#686a64]">
							<span>{isVi ? "Quy tắc đang bật" : "Active rules"}</span>
							<Sparkles size={17} className="text-[#39724b]" />
						</div>
						<p className="mt-2 text-2xl font-semibold text-[#20221f]">
							{activeCount} / {visibleRules.length}
						</p>
						<p className="mt-1 text-xs text-[#64665f]">
							{isVi ? "Ưu tiên số lớn hơn khi trùng ngày" : "Higher priority wins on overlap"}
						</p>
					</article>

					<article className="rounded-xl border border-[#e0e0da] bg-white p-4">
						<div className="flex items-center justify-between text-xs font-medium text-[#686a64]">
							<span>{isVi ? "Lặp theo ngày trong tuần" : "Recurring weekly"}</span>
							<Repeat size={17} className="text-[#39724b]" />
						</div>
						<p className="mt-2 text-2xl font-semibold text-[#20221f]">{weeklyCount}</p>
						<p className="mt-1 text-xs text-[#64665f]">
							{isVi ? "Thứ 2 – Chủ nhật (kèm mùa tùy chọn)" : "ISO weekdays Mon–Sun"}
						</p>
					</article>

					<article className="rounded-xl border border-[#e0e0da] bg-white p-4">
						<div className="flex items-center justify-between text-xs font-medium text-[#686a64]">
							<span>{isVi ? "Ngày lễ / Ngày cụ thể" : "Specific holiday dates"}</span>
							<CalendarDays size={17} className="text-[#39724b]" />
						</div>
						<p className="mt-2 text-2xl font-semibold text-[#20221f]">{specificDateCount}</p>
						<p className="mt-1 text-xs text-[#64665f]">
							{isVi ? "Áp dụng chính xác cho 1 ngày" : "Overrides matching weekday at tie priority"}
						</p>
					</article>
				</section>
			)}

			{error && (
				<p
					role="alert"
					className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-4 py-3 text-sm text-[#9c4339]"
				>
					{error}
				</p>
			)}

			{/* Rules Table */}
			<section className="overflow-hidden rounded-xl border border-[#e0e0da] bg-white">
				<div className="flex items-center justify-between border-b border-[#e8e8e2] px-5 py-4">
					<div>
						<h2 className="text-base font-semibold text-[#20221f]">
							{isVi ? "Danh sách quy tắc giá" : "Space pricing rules"}
						</h2>
						<p className="mt-0.5 text-xs text-[#64665f]">
							{isVi
								? "Lưu ý: Nếu khung giờ trống có nhập sẵn tổng giá thủ công thì giá khung giờ đó sẽ được ưu tiên."
								: "Note: Availability slots with a manually specified slot price take precedence over hourly pricing rules."}
						</p>
					</div>
					<span className="text-xs font-semibold text-[#64665f]">
						{visibleRules.length} {isVi ? "quy tắc" : "rules"}
					</span>
				</div>

				<div className="overflow-x-auto">
					<table className="w-full min-w-210 border-collapse text-left text-sm">
						<thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
							<tr>
								<th className="px-5 py-3">{isVi ? "Tên quy tắc" : "Rule"}</th>
								<th className="px-4 py-3">{isVi ? "Lịch áp dụng" : "Schedule"}</th>
								<th className="px-4 py-3">{isVi ? "Điều chỉnh" : "Adjustment"}</th>
								<th className="px-4 py-3">{isVi ? "Giá áp dụng/giờ" : "Effective / hr"}</th>
								<th className="px-4 py-3">{isVi ? "Ưu tiên" : "Priority"}</th>
								<th className="px-4 py-3">{isVi ? "Trạng thái" : "Status"}</th>
								<th className="px-5 py-3 text-right">{isVi ? "Thao tác" : "Actions"}</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-[#eeeeea]">
							{rulesLoading && (
								<tr>
									<td colSpan={7} className="px-5 py-12 text-center text-[#64665f]">
										{messages.common.loading}
									</td>
								</tr>
							)}
							{!rulesLoading &&
								sortedRules.map((rule) => {
									const effective = selectedSpace
										? computeEffectiveHourlyRate(
												selectedSpace.hourlyRate,
												rule.adjustmentType,
												rule.adjustmentValue,
											)
										: 0;
									return (
										<tr key={rule.ruleId} className="hover:bg-[#fcfcfa]">
											<td className="px-5 py-3.5">
												<p className="font-semibold text-[#20221f]">{rule.name}</p>
												<p className="mt-0.5 text-xs text-[#64665f]">{rule.ruleType}</p>
											</td>
											<td className="px-4 py-3.5 text-[#343630]">
												{renderScheduleSummary(rule)}
											</td>
											<td className="px-4 py-3.5">
												<span
													className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
														rule.adjustmentType.toUpperCase() === "OVERRIDE_RATE"
															? "bg-[#e6ebf2] text-[#355175]"
															: rule.adjustmentValue >= 0
																? "bg-[#f8edd9] text-[#93651e]"
																: "bg-[#e5f0e8] text-[#39724b]"
													}`}
												>
													{formatAdjustmentBadge(rule.adjustmentType, rule.adjustmentValue)}
												</span>
											</td>
											<td className="whitespace-nowrap px-4 py-3.5 font-semibold text-[#20221f]">
												{selectedSpace ? formatVnd(effective) : "—"}
											</td>
											<td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#454741]">
												#{rule.priority}
											</td>
											<td className="px-4 py-3.5">
												<button
													type="button"
													disabled={togglingId === rule.ruleId}
													onClick={() => void handleToggleActive(rule)}
													className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-opacity disabled:opacity-50 ${
														rule.isActive
															? "bg-[#e5f0e8] text-[#39724b]"
															: "bg-[#eeeeea] text-[#686a64]"
													}`}
												>
													{rule.isActive
														? isVi
															? "Đang bật"
															: "Active"
														: isVi
															? "Đang tắt"
															: "Inactive"}
												</button>
											</td>
											<td className="px-5 py-3.5 text-right">
												<div className="flex justify-end gap-2">
													<Button
														type="button"
														size="sm"
														variant="secondary"
														onClick={() => openEditModal(rule)}
													>
														<Pencil size={14} />
														{isVi ? "Sửa" : "Edit"}
													</Button>
													<Button
														type="button"
														size="sm"
														variant="dangerOutline"
														onClick={() => setDeletingRule(rule)}
													>
														<Trash2 size={14} />
														{isVi ? "Xóa" : "Delete"}
													</Button>
												</div>
											</td>
										</tr>
									);
								})}
							{!rulesLoading && sortedRules.length === 0 && (
								<tr>
									<td colSpan={7} className="px-5 py-12 text-center text-[#64665f]">
										{selectedSpace
											? isVi
												? "Chưa có quy tắc giá nào cho không gian này. Hãy bấm “Thêm quy tắc giá” hoặc chọn một mẫu gợi ý phía trên."
												: "No pricing rules configured for this space yet. Add one or pick a quick template above."
											: isVi
												? "Hãy tạo Studio hoặc Phòng tối trước khi thiết lập quy tắc giá."
												: "Create a Studio or Darkroom first to configure pricing rules."}
									</td>
								</tr>
							)}
						</tbody>
					</table>
				</div>
			</section>

			{/* Create / Edit Rule Modal */}
			{modalOpen && selectedSpace && (
				<div
					className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/40 p-4"
					onMouseDown={(e) => {
						if (e.target === e.currentTarget && !saving) setModalOpen(false);
					}}
				>
					<section
						role="dialog"
						aria-modal="true"
						className="my-auto w-full max-w-lg rounded-xl border border-[#e0e0da] bg-white p-6 shadow-xl"
						onMouseDown={(e) => e.stopPropagation()}
					>
						<div className="flex items-start justify-between gap-3">
							<div>
								<p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#64665f]">
									{selectedSpace.name} · {formatVnd(selectedSpace.hourlyRate)}/h
								</p>
								<h2 className="mt-1 text-lg font-semibold text-[#20221f]">
									{editingRule
										? isVi
											? "Chỉnh sửa quy tắc giá"
											: "Edit pricing rule"
										: isVi
											? "Thêm quy tắc giá mới"
											: "New space pricing rule"}
								</h2>
							</div>
							<button
								type="button"
								onClick={() => setModalOpen(false)}
								aria-label="Close"
								className="flex h-8 w-8 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]"
							>
								<X size={18} />
							</button>
						</div>

						<form onSubmit={(e) => void handleSaveRule(e)} className="mt-4 space-y-4">
							{formError && (
								<p
									role="alert"
									className="rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3 py-2 text-xs text-[#9c4339]"
								>
									{formError}
								</p>
							)}

							<label className="grid gap-1 text-sm font-medium text-[#343630]">
								{isVi ? "Tên quy tắc giá" : "Rule name"}
								<input
									required
									maxLength={150}
									value={name}
									onChange={(e) => setName(e.target.value)}
									placeholder={
										isVi
											? "VD: Phụ phí Studio cuối tuần"
											: "e.g. Weekend Daylight Studio Peak"
									}
									className={fieldClass}
								/>
							</label>

							<div className="grid gap-3 sm:grid-cols-2">
								<label className="grid gap-1 text-sm font-medium text-[#343630]">
									{isVi ? "Loại lịch" : "Rule type"}
									<select
										value={ruleType}
										onChange={(e) =>
											setRuleType(e.target.value as ProviderPricingRuleType)
										}
										className={fieldClass}
									>
										<option value="RECURRING_WEEKLY">
											{isVi ? "Lặp theo thứ trong tuần" : "Recurring weekly"}
										</option>
										<option value="SPECIFIC_DATE">
											{isVi ? "Ngày lễ / Ngày cụ thể" : "Specific date"}
										</option>
									</select>
								</label>

								<label className="grid gap-1 text-sm font-medium text-[#343630]">
									{isVi ? "Độ ưu tiên (1 – 1000)" : "Priority (1 – 1000)"}
									<input
										type="number"
										required
										min={1}
										max={1000}
										step={1}
										value={priority}
										onChange={(e) => setPriority(e.target.value)}
										className={fieldClass}
									/>
								</label>
							</div>

							{ruleType === "RECURRING_WEEKLY" ? (
								<div className="space-y-3 rounded-lg border border-[#e8e8e2] bg-[#fafaf7] p-3.5">
									<div>
										<p className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#64665f]">
											{isVi ? "Các ngày áp dụng trong tuần" : "Applicable weekdays"}
										</p>
										<div className="flex flex-wrap gap-1.5">
											{ISO_WEEKDAYS.map((w) => {
												const active = daysOfWeek.includes(w.day);
												return (
													<button
														key={w.day}
														type="button"
														aria-pressed={active}
														onClick={() => toggleWeekday(w.day)}
														className={`h-9 min-w-11 rounded-md border px-2.5 text-xs font-semibold transition-colors ${
															active
																? "border-[#39724b] bg-[#39724b] text-white"
																: "border-[#d8d8d1] bg-white text-[#454741] hover:bg-[#f0f0ec]"
														}`}
													>
														{isVi ? w.shortVi : w.shortEn}
													</button>
												);
											})}
										</div>
									</div>

									<div className="grid gap-3 sm:grid-cols-2">
										<label className="grid gap-1 text-xs font-medium text-[#454741]">
											{isVi ? "Từ ngày (không bắt buộc)" : "Season starts on (optional)"}
											<input
												type="date"
												value={startsOn}
												onChange={(e) => setStartsOn(e.target.value)}
												className={fieldClass}
											/>
										</label>
										<label className="grid gap-1 text-xs font-medium text-[#454741]">
											{isVi ? "Đến ngày (không bắt buộc)" : "Season ends on (optional)"}
											<input
												type="date"
												value={endsOn}
												onChange={(e) => setEndsOn(e.target.value)}
												className={fieldClass}
											/>
										</label>
									</div>
								</div>
							) : (
								<label className="grid gap-1 text-sm font-medium text-[#343630]">
									{isVi ? "Ngày áp dụng cụ thể" : "Specific holiday / event date"}
									<input
										type="date"
										required
										value={specificDate}
										onChange={(e) => setSpecificDate(e.target.value)}
										className={fieldClass}
									/>
								</label>
							)}

							<div className="grid gap-3 sm:grid-cols-2">
								<label className="grid gap-1 text-sm font-medium text-[#343630]">
									{isVi ? "Kiểu điều chỉnh giá" : "Adjustment type"}
									<select
										value={adjustmentType}
										onChange={(e) =>
											setAdjustmentType(
												e.target.value as ProviderPricingAdjustmentType,
											)
										}
										className={fieldClass}
									>
										<option value="PERCENTAGE">
											{isVi ? "Theo phần trăm (%)" : "Percentage (%)"}
										</option>
										<option value="FIXED_AMOUNT">
											{isVi ? "Cộng/trừ số tiền (VND/giờ)" : "Fixed delta (VND/hr)"}
										</option>
										<option value="OVERRIDE_RATE">
											{isVi ? "Ghi đè đơn giá mới (VND/giờ)" : "Override rate (VND/hr)"}
										</option>
									</select>
								</label>

								<label className="grid gap-1 text-sm font-medium text-[#343630]">
									{adjustmentType === "PERCENTAGE"
										? isVi
											? "Giá trị (% · âm để giảm giá)"
											: "Value (% · negative for discount)"
										: isVi
											? "Số tiền (VND/giờ)"
											: "Amount (VND/hr)"}
									<input
										type="number"
										required
										step="0.01"
										min={
											adjustmentType === "PERCENTAGE"
												? -100
												: adjustmentType === "OVERRIDE_RATE"
													? 0
													: undefined
										}
										max={adjustmentType === "PERCENTAGE" ? 1000 : undefined}
										value={adjustmentValue}
										onChange={(e) => setAdjustmentValue(e.target.value)}
										className={fieldClass}
									/>
								</label>
							</div>

							{Number.isFinite(Number(adjustmentValue)) && (
								<div className="flex items-center justify-between rounded-lg border border-[#d6e5d9] bg-[#f2f8f3] px-3.5 py-2.5 text-xs">
									<span className="text-[#454741]">
										{isVi ? "Đơn giá áp dụng dự kiến:" : "Preview effective hourly rate:"}
									</span>
									<strong className="text-sm text-[#2f603e]">
										{formatVnd(
											computeEffectiveHourlyRate(
												selectedSpace.hourlyRate,
												adjustmentType,
												Number(adjustmentValue),
											),
										)}
										/h
									</strong>
								</div>
							)}

							<label className="flex items-center gap-2.5 text-sm font-medium text-[#343630]">
								<input
									type="checkbox"
									checked={isActive}
									onChange={(e) => setIsActive(e.target.checked)}
									className="h-4 w-4 rounded border-[#d8d8d1] accent-[#39724b]"
								/>
								<span>
									{isVi
										? "Kích hoạt quy tắc giá này ngay"
										: "Enable this pricing rule immediately"}
								</span>
							</label>

							<ModalActions>
								<Button
									type="button"
									variant="secondary"
									onClick={() => setModalOpen(false)}
								>
									{isVi ? "Hủy" : "Cancel"}
								</Button>
								<Button type="submit" variant="primary" disabled={saving}>
									{saving
										? isVi
											? "Đang lưu…"
											: "Saving…"
										: isVi
											? "Lưu quy tắc"
											: "Save rule"}
								</Button>
							</ModalActions>
						</form>
					</section>
				</div>
			)}

			{deletingRule && (
				<ConfirmDeleteDialog
					title={isVi ? "Xóa quy tắc giá này?" : "Delete this pricing rule?"}
					description={
						isVi
							? `Quy tắc “${deletingRule.name}” sẽ bị xóa vĩnh viễn khỏi không gian này.`
							: `“${deletingRule.name}” will be permanently deleted from this space.`
					}
					confirming={deletingBusy}
					onCancel={() => {
						if (!deletingBusy) setDeletingRule(null);
					}}
					onConfirm={() => void handleConfirmDelete()}
				/>
			)}
		</div>
	);
}

export default function ProviderPricingPoliciesPage() {
	return (
		<Suspense fallback={<div className="p-8 text-center text-sm text-[#64665f]">Loading pricing rules…</div>}>
			<ProviderPricingPoliciesContent />
		</Suspense>
	);
}
