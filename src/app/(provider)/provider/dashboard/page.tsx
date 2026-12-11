"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
	CalendarClock,
	FlaskConical,
	MessageSquareMore,
	RefreshCw,
	Wrench,
} from "lucide-react";
import { PageHeader } from "@/shared/components/PageHeader";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import {
	addDaysToDateString,
	formatDisplayDateTimeRange,
	getVietnamDateString,
} from "@/shared/utils/scheduleTimezone";
import { clearApiCache } from "@/services/apiCache";
import { listMyProviderSpaces } from "@/features/provider-space/api";
import { listProviderBookings } from "@/features/provider-reservation/api";
import type { ProviderBooking } from "@/features/provider-reservation";
import { getMyProviderDashboard } from "@/features/provider-dashboard/api";
import { listMyProviderMaintenance } from "@/features/provider-maintenance/api";
import { listMyProviderChemicals } from "@/features/provider-chemical/api";
import { listProviderReviews } from "@/features/provider-review/api";
import {
	ProviderMetricCard,
	ProviderUpcomingReservations,
} from "@/shared/components/provider-dashboard";
import type { UpcomingReservation } from "@/shared/components/provider-dashboard/ProviderUpcomingReservations";

const ProviderReservationStatus = dynamic(
	() => import("@/shared/components/provider-dashboard").then((m) => m.ProviderReservationStatus),
	{ ssr: false, loading: () => <div className="h-80 animate-pulse rounded-xl border border-[#e0e0da] bg-[#f8f8f5]" /> },
);
const ProviderSpacePerformance = dynamic(
	() => import("@/shared/components/provider-dashboard").then((m) => m.ProviderSpacePerformance),
	{ ssr: false, loading: () => <div className="h-80 animate-pulse rounded-xl border border-[#e0e0da] bg-[#f8f8f5]" /> },
);

const fetchPageSize = 100;
const EXPIRING_SOON_DAYS = 14;

const initialReservationStatus = [
	{ name: "Confirmed", value: 0 },
	{ name: "Pending", value: 0 },
	{ name: "In progress", value: 0 },
	{ name: "Completed", value: 0 },
	{ name: "Cancelled", value: 0 },
	{ name: "No show", value: 0 },
	{ name: "Other", value: 0 },
];

type OperationalAlerts = {
	todayBookingsCount: number;
	inProgressBookingsCount: number;
	inProgressMaintenanceCount: number;
	lowStockChemicalsCount: number;
	expiringChemicalsCount: number;
	pendingReviewsCount: number;
	averageRating: number | null;
};

const initialAlerts: OperationalAlerts = {
	todayBookingsCount: 0,
	inProgressBookingsCount: 0,
	inProgressMaintenanceCount: 0,
	lowStockChemicalsCount: 0,
	expiringChemicalsCount: 0,
	pendingReviewsCount: 0,
	averageRating: null,
};

async function fetchAllProviderBookings(): Promise<{
	items: ProviderBooking[];
	totalItems: number;
}> {
	const firstPage = await listProviderBookings({ page: 1, pageSize: fetchPageSize });
	let rawItems = firstPage.items;
	if (firstPage.totalPages > 1) {
		const remaining = await Promise.all(
			Array.from({ length: firstPage.totalPages - 1 }, (_, idx) =>
				listProviderBookings({ page: idx + 2, pageSize: fetchPageSize }),
			),
		);
		rawItems = [firstPage.items, ...remaining.map((p) => p.items)].flat();
	}
	const seen = new Set<string>();
	const items: ProviderBooking[] = [];
	for (const item of rawItems) {
		if (!seen.has(item.bookingId)) {
			seen.add(item.bookingId);
			items.push(item);
		}
	}
	return { items, totalItems: firstPage.totalItems };
}

export default function DashboardPage() {
	const revalidationVersion = useApiRevalidationVersion();
	const { messages } = useProviderLanguage();
	const t = messages.dashboard;
	const ac = t.actionCenter;

	const [reloadKey, setReloadKey] = useState(0);
	const [loading, setLoading] = useState(true);
	const [hasLoadedOnce, setHasLoadedOnce] = useState(false);

	const [liveTotals, setLiveTotals] = useState<{
		totalSpaces: number | null;
		activeSpaces: number | null;
		totalEquipment: number | null;
		activeEquipment: number | null;
		totalBookings: number | null;
		liveRevenue: number | null;
	} | null>(null);
	const [liveStatusDist, setLiveStatusDist] = useState(initialReservationStatus);
	const [liveUpcoming, setLiveUpcoming] = useState<UpcomingReservation[]>([]);
	const [liveSpacePerf, setLiveSpacePerf] = useState<{ name: string; bookings: number }[]>([]);
	const [alerts, setAlerts] = useState<OperationalAlerts>(initialAlerts);
	const [loadError, setLoadError] = useState(false);

	useEffect(() => {
		let cancelled = false;
		Promise.allSettled([
			getMyProviderDashboard(),
			listMyProviderSpaces({ page: 1, pageSize: 100 }),
			fetchAllProviderBookings(),
			listMyProviderMaintenance({ status: "IN_PROGRESS", page: 1, pageSize: 1 }),
			listMyProviderChemicals({ page: 1, pageSize: 100 }),
			listProviderReviews({ page: 1, pageSize: 100 }),
		])
			.then(([dashRes, spacesRes, bookingsRes, maintenanceRes, chemicalsRes, reviewsRes]) => {
				if (cancelled) return;
				setLoadError(
					[dashRes, spacesRes, bookingsRes].some((result) => result.status === "rejected"),
				);
				const dash = dashRes.status === "fulfilled" ? dashRes.value : null;
				const spaces = spacesRes.status === "fulfilled" ? spacesRes.value : null;
				const bookings = bookingsRes.status === "fulfilled" ? bookingsRes.value : null;
				const inProgressMaint =
					maintenanceRes.status === "fulfilled" ? maintenanceRes.value.totalItems : 0;
				const chemicalItems =
					chemicalsRes.status === "fulfilled" ? chemicalsRes.value.items : [];
				const reviewsData = reviewsRes.status === "fulfilled" ? reviewsRes.value : null;

				const bookingItems = bookings?.items ?? [];

				setLiveTotals({
					totalSpaces: dash?.totalSpaces ?? null,
					activeSpaces: dash?.activeSpaces ?? null,
					totalEquipment: dash?.totalEquipment ?? null,
					activeEquipment: dash?.activeEquipment ?? null,
					totalBookings: bookings?.totalItems ?? null,
					liveRevenue: dash?.revenue ?? null,
				});

				const bySpace = new Map<string, number>();
				for (const s of spaces?.items ?? []) {
					bySpace.set(s.name, 0);
				}

				const today = getVietnamDateString();
				const expiringCutoff = addDaysToDateString(today, EXPIRING_SOON_DAYS);

				const counts = {
					Confirmed: 0,
					Pending: 0,
					InProgress: 0,
					Completed: 0,
					Cancelled: 0,
					NoShow: 0,
					Other: 0,
				};
				let todayBookingsCount = 0;

				for (const b of bookingItems) {
					const st = b.status.toUpperCase();
					if (st === "CONFIRMED") counts.Confirmed += 1;
					else if (st === "IN_PROGRESS") counts.InProgress += 1;
					else if (st === "COMPLETED") counts.Completed += 1;
					else if (st === "CANCELLED") counts.Cancelled += 1;
					else if (st === "AWAITING_DEPOSIT") counts.Pending += 1;
					else if (st === "NO_SHOW") counts.NoShow += 1;
					else counts.Other += 1;

					if (
						b.bookingDate.slice(0, 10) === today &&
						st !== "CANCELLED" &&
						st !== "NO_SHOW"
					) {
						todayBookingsCount += 1;
					}

					bySpace.set(b.spaceName, (bySpace.get(b.spaceName) ?? 0) + 1);
				}

				const lowStockChemicalsCount = chemicalItems.filter((c) => c.isLowStock).length;
				const expiringChemicalsCount = chemicalItems.filter(
					(c) => Boolean(c.expiresOn) && c.expiresOn!.slice(0, 10) <= expiringCutoff,
				).length;
				const pendingReviewsCount = (reviewsData?.items ?? []).filter(
					(r) => !r.providerReply?.trim(),
				).length;

				setAlerts({
					todayBookingsCount,
					inProgressBookingsCount: counts.InProgress,
					inProgressMaintenanceCount: inProgressMaint,
					lowStockChemicalsCount,
					expiringChemicalsCount,
					pendingReviewsCount,
					averageRating:
						reviewsData && reviewsData.totalReviews > 0 ? reviewsData.averageRating : null,
				});

				setLiveStatusDist([
					{ name: "Confirmed", value: counts.Confirmed },
					{ name: "Pending", value: counts.Pending },
					{ name: "In progress", value: counts.InProgress },
					{ name: "Completed", value: counts.Completed },
					{ name: "Cancelled", value: counts.Cancelled },
					{ name: "No show", value: counts.NoShow },
					{ name: "Other", value: counts.Other },
				]);

				setLiveSpacePerf(
					[...bySpace.entries()]
						.map(([name, bk]) => ({ name, bookings: bk }))
						.sort((a, b) => b.bookings - a.bookings)
						.slice(0, 5),
				);

				setLiveUpcoming(
					bookingItems
						.filter((booking) => {
							const st = booking.status.toUpperCase();
							if (st === "IN_PROGRESS") return true;
							return (
								(st === "AWAITING_DEPOSIT" || st === "CONFIRMED") &&
								booking.bookingDate.slice(0, 10) >= today
							);
						})
						.sort((a, b) => {
							const aInProgress = a.status.toUpperCase() === "IN_PROGRESS" ? 0 : 1;
							const bInProgress = b.status.toUpperCase() === "IN_PROGRESS" ? 0 : 1;
							if (aInProgress !== bInProgress) return aInProgress - bInProgress;
							return `${a.bookingDate}T${a.startTime}`.localeCompare(
								`${b.bookingDate}T${b.startTime}`,
							);
						})
						.slice(0, 5)
						.map((b) => {
							const st = b.status.toUpperCase();
							return {
								id: b.bookingId,
								customer: b.photographerName,
								space: b.spaceName,
								schedule: formatDisplayDateTimeRange(
									b.bookingDate,
									b.startTime,
									b.endTime,
								),
								status:
									st === "IN_PROGRESS"
										? ("In progress" as const)
										: st === "CONFIRMED"
											? ("Confirmed" as const)
											: ("Pending" as const),
								isToday: b.bookingDate.slice(0, 10) === today,
							};
						}),
				);
			})
			.finally(() => {
				if (!cancelled) {
					setLoading(false);
					setHasLoadedOnce(true);
				}
			});
		return () => {
			cancelled = true;
		};
	}, [reloadKey, revalidationVersion]);

	function handleRefresh() {
		clearApiCache();
		setLoading(true);
		setReloadKey((k) => k + 1);
	}

	const displayRevenue = liveTotals?.liveRevenue;
	const displayBookings = liveTotals?.totalBookings;
	const isInitialLoading = loading && !hasLoadedOnce;
	const totalChemicalAlerts = alerts.lowStockChemicalsCount + alerts.expiringChemicalsCount;

	return (
		<div className="mx-auto w-full max-w-375">
			<div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
				<div className="min-w-0 flex-1">
					<PageHeader
						eyebrow={messages.common.providerWorkspace}
						title={t.title}
						description={t.description}
					/>
				</div>
				<div className="flex shrink-0 items-center sm:pt-2">
					<button
						type="button"
						onClick={handleRefresh}
						disabled={loading}
						className="inline-flex h-9 items-center gap-2 rounded-md border border-[#d8d8d1] bg-white px-3.5 text-sm font-medium text-[#343630] transition-colors hover:bg-[#f3f5ef] disabled:opacity-60"
					>
						<RefreshCw size={15} className={loading ? "animate-spin" : ""} />
						<span>{loading ? t.refreshing : t.refresh}</span>
					</button>
				</div>
			</div>

			{loadError && (
				<p
					role="alert"
					className="mb-4 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-4 py-3 text-sm text-[#9c4339]"
				>
					{t.loadError}
				</p>
			)}

			{/* Metrics */}
			<section
				aria-label="Provider metrics"
				className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
			>
				{isInitialLoading ? (
					Array.from({ length: 4 }).map((_, idx) => (
						<div
							key={idx}
							className="h-28 animate-pulse rounded-xl border border-[#e2e4dd] bg-[#f8f8f5]"
						/>
					))
				) : (
					<>
						<ProviderMetricCard
							label={t.metrics.revenue}
							value={
								displayRevenue == null
									? "—"
									: `₫${new Intl.NumberFormat("vi-VN").format(displayRevenue)}`
							}
							delay={0}
							href="/provider/reservations"
						/>

						<ProviderMetricCard
							label={t.metrics.reservations}
							value={displayBookings == null ? "—" : displayBookings.toLocaleString()}
							delay={80}
							href="/provider/reservations"
						/>

						<ProviderMetricCard
							label={t.metrics.creativeSpaces}
							value={
								liveTotals?.totalSpaces == null ? "—" : String(liveTotals.totalSpaces)
							}
							change={
								liveTotals?.activeSpaces == null
									? undefined
									: `${liveTotals.activeSpaces} ${t.metrics.activeSpaces}`
							}
							delay={160}
							href="/provider/creative-spaces"
						/>

						<ProviderMetricCard
							label={t.metrics.equipment}
							value={
								liveTotals?.totalEquipment == null
									? "—"
									: String(liveTotals.totalEquipment)
							}
							change={
								liveTotals?.activeEquipment == null
									? undefined
									: `${liveTotals.activeEquipment} ${t.metrics.availableEquipment}`
							}
							delay={240}
							href="/provider/equipment"
						/>
					</>
				)}
			</section>

			{/* Operational Alerts / Action Center */}
			<section
				aria-label={ac.title}
				className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
			>
				{isInitialLoading ? (
					Array.from({ length: 4 }).map((_, idx) => (
						<div
							key={idx}
							className="h-24 animate-pulse rounded-xl border border-[#e2e4dd] bg-[#f8f8f5]"
						/>
					))
				) : (
					<>
						<Link
							href="/provider/reservations"
							className={`flex items-start gap-3 rounded-xl border bg-white p-4 transition-all hover:-translate-y-0.5 hover:shadow-sm ${
								alerts.inProgressBookingsCount > 0 || alerts.todayBookingsCount > 0
									? "border-[#c7dbc9]"
									: "border-[#e2e4dd]"
							}`}
						>
							<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e5f0e8] text-[#39724b]">
								<CalendarClock size={18} />
							</span>
							<div className="min-w-0 flex-1">
								<p className="text-xs font-medium text-[#686a64]">
									{ac.todayBookings}
								</p>
								<p className="mt-1 text-xl font-semibold text-[#20221f]">
									{alerts.todayBookingsCount}
								</p>
								<p className="mt-0.5 text-xs text-[#64665f]">
									{alerts.todayBookingsCount} {ac.todayBookingsDetail} ·{" "}
									<span
										className={
											alerts.inProgressBookingsCount > 0
												? "font-semibold text-[#1e5c8a]"
												: ""
										}
									>
										{alerts.inProgressBookingsCount} {ac.inProgressSuffix}
									</span>
								</p>
							</div>
						</Link>

						<Link
							href="/provider/maintenance"
							className={`flex items-start gap-3 rounded-xl border bg-white p-4 transition-all hover:-translate-y-0.5 hover:shadow-sm ${
								alerts.inProgressMaintenanceCount > 0
									? "border-[#e5d2a7]"
									: "border-[#e2e4dd]"
							}`}
						>
							<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f8edd9] text-[#93651e]">
								<Wrench size={18} />
							</span>
							<div className="min-w-0 flex-1">
								<p className="text-xs font-medium text-[#686a64]">
									{ac.activeMaintenance}
								</p>
								<p className="mt-1 text-xl font-semibold text-[#20221f]">
									{alerts.inProgressMaintenanceCount}
								</p>
								<p className="mt-0.5 text-xs text-[#64665f]">
									{alerts.inProgressMaintenanceCount > 0
										? `${alerts.inProgressMaintenanceCount} ${ac.activeMaintenanceDetail}`
										: ac.allClear}
								</p>
							</div>
						</Link>

						<Link
							href="/provider/equipment"
							className={`flex items-start gap-3 rounded-xl border bg-white p-4 transition-all hover:-translate-y-0.5 hover:shadow-sm ${
								totalChemicalAlerts > 0
									? "border-[#e6c3bd]"
									: "border-[#e2e4dd]"
							}`}
						>
							<span
								className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
									totalChemicalAlerts > 0
										? "bg-[#fbefed] text-[#a34d42]"
										: "bg-[#f0f0ec] text-[#686a64]"
								}`}
							>
								<FlaskConical size={18} />
							</span>
							<div className="min-w-0 flex-1">
								<p className="text-xs font-medium text-[#686a64]">
									{ac.chemicalAlerts}
								</p>
								<p className="mt-1 text-xl font-semibold text-[#20221f]">
									{totalChemicalAlerts}
								</p>
								<p className="mt-0.5 text-xs text-[#64665f]">
									{totalChemicalAlerts > 0
										? `${alerts.lowStockChemicalsCount} ${ac.lowStockLabel} · ${alerts.expiringChemicalsCount} ${ac.expiringLabel}`
										: ac.allClear}
								</p>
							</div>
						</Link>

						<Link
							href="/provider/review"
							className={`flex items-start gap-3 rounded-xl border bg-white p-4 transition-all hover:-translate-y-0.5 hover:shadow-sm ${
								alerts.pendingReviewsCount > 0
									? "border-[#e5d2a7]"
									: "border-[#e2e4dd]"
							}`}
						>
							<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#edf2ee] text-[#315f40]">
								<MessageSquareMore size={18} />
							</span>
							<div className="min-w-0 flex-1">
								<p className="text-xs font-medium text-[#686a64]">
									{ac.pendingReviews}
								</p>
								<p className="mt-1 text-xl font-semibold text-[#20221f]">
									{alerts.pendingReviewsCount}
								</p>
								<p className="mt-0.5 text-xs text-[#64665f]">
									{alerts.pendingReviewsCount > 0
										? `${alerts.pendingReviewsCount} ${ac.pendingReviewsDetail}`
										: ac.allClear}
									{alerts.averageRating != null
										? ` · ${ac.avgRatingPrefix} ${alerts.averageRating.toFixed(1)}★`
										: ""}
								</p>
							</div>
						</Link>
					</>
				)}
			</section>

			{/* Main analytics */}
			<section className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)]">
				{isInitialLoading ? (
					<div className="h-80 animate-pulse rounded-xl border border-[#e0e0da] bg-[#f8f8f5]" />
				) : (
					<ProviderReservationStatus
						data={liveStatusDist}
						total={liveStatusDist.reduce((total, item) => total + item.value, 0)}
					/>
				)}
			</section>

			{/* Space performance + upcoming reservations */}
			<section className="mt-4 grid gap-4 xl:grid-cols-[minmax(320px,0.8fr)_minmax(0,1.65fr)]">
				{isInitialLoading ? (
					<>
						<div className="h-80 animate-pulse rounded-xl border border-[#e0e0da] bg-[#f8f8f5]" />
						<div className="h-80 animate-pulse rounded-xl border border-[#e0e0da] bg-[#f8f8f5]" />
					</>
				) : (
					<>
						<ProviderSpacePerformance data={liveSpacePerf} />

						<ProviderUpcomingReservations data={liveUpcoming} />
					</>
				)}
			</section>

			{/* Quick links */}
			<section className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
				<Link
					href="/provider/creative-spaces"
					className="rounded-xl border border-[#e2e4dd] bg-white p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#cdd2c5] hover:shadow-md"
				>
					<p className="text-sm font-semibold text-[#20221f]">
						{messages.nav.creativeSpaces}
					</p>
					<p className="mt-1 text-xs leading-5 text-[#64665f]">
						{t.quickLinks.creativeSpacesDetail}
					</p>
				</Link>

				<Link
					href="/provider/equipment"
					className="rounded-xl border border-[#e2e4dd] bg-white p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#cdd2c5] hover:shadow-md"
				>
					<p className="text-sm font-semibold text-[#20221f]">
						{messages.nav.equipment}
					</p>
					<p className="mt-1 text-xs leading-5 text-[#64665f]">
						{t.quickLinks.equipmentDetail}
					</p>
				</Link>

				<Link
					href="/provider/maintenance"
					className="rounded-xl border border-[#e2e4dd] bg-white p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#cdd2c5] hover:shadow-md"
				>
					<p className="text-sm font-semibold text-[#20221f]">
						{t.quickLinks.maintenance}
					</p>
					<p className="mt-1 text-xs leading-5 text-[#64665f]">
						{t.quickLinks.maintenanceDetail}
					</p>
				</Link>

				<Link
					href="/provider/packages"
					className="rounded-xl border border-[#e2e4dd] bg-white p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#cdd2c5] hover:shadow-md"
				>
					<p className="text-sm font-semibold text-[#20221f]">
						{t.quickLinks.packages}
					</p>
					<p className="mt-1 text-xs leading-5 text-[#64665f]">
						{t.quickLinks.packagesDetail}
					</p>
				</Link>

				<Link
					href="/provider/reservations"
					className="rounded-xl border border-[#e2e4dd] bg-white p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#cdd2c5] hover:shadow-md"
				>
					<p className="text-sm font-semibold text-[#20221f]">
						{messages.nav.reservations}
					</p>
					<p className="mt-1 text-xs leading-5 text-[#64665f]">
						{t.quickLinks.reservationsDetail}
					</p>
				</Link>
			</section>
		</div>
	);
}
