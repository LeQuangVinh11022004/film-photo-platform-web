"use client";

import Link from "next/link";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";

export type UpcomingReservationStatus = "In progress" | "Confirmed" | "Pending";

export type UpcomingReservation = {
	id: string;
	customer: string;
	space: string;
	schedule: string;
	status: UpcomingReservationStatus;
	isToday?: boolean;
};

type ProviderUpcomingReservationsProps = {
	data: UpcomingReservation[];
};

export function ProviderUpcomingReservations({
	data,
}: ProviderUpcomingReservationsProps) {
	const { messages } = useProviderLanguage();
	const u = messages.dashboard.upcoming;
	const s = messages.dashboard.status;

	const statusLabelMap: Record<UpcomingReservationStatus, string> = {
		"In progress": s.inProgress,
		Confirmed: s.confirmed,
		Pending: s.pending,
	};

	const statusBadgeClass = (status: UpcomingReservationStatus) => {
		if (status === "In progress") return "bg-[#e3eff8] text-[#1e5c8a]";
		if (status === "Confirmed") return "bg-[#e6f0e8] text-[#39724b]";
		return "bg-[#f8edd9] text-[#9a6a20]";
	};

	return (
		<article className="rounded-xl border border-[#e2e4dd] bg-white">
			<div className="flex items-start justify-between gap-4 border-b border-[#eeeeea] px-5 py-5 sm:px-6">
				<div>
					<h2 className="text-base font-semibold text-[#20221f]">
						{u.title}
					</h2>

					<p className="mt-1 text-sm text-[#64665f]">
						{u.description}
					</p>
				</div>

				<Link
					href="/provider/reservations"
					className="shrink-0 text-xs font-semibold text-[#4d875d] hover:text-[#376844]"
				>
					{u.viewAll}
				</Link>
			</div>

			<div className="divide-y divide-[#eeeeea]">
				{data.length === 0 && (
					<p className="px-5 py-8 text-center text-sm text-[#64665f] sm:px-6">
						{u.empty}
					</p>
				)}
				{data.map((reservation, index) => (
					<div
						key={`${reservation.id}-${index}`}
						className="flex flex-col gap-2 px-5 py-4 transition-colors hover:bg-[#fafbf8] sm:flex-row sm:items-center sm:justify-between sm:px-6"
					>
						<div className="min-w-0 flex-1">
							<div className="flex flex-wrap items-center gap-2">
								<p className="truncate text-sm font-semibold text-[#292b27]">
									{reservation.customer}
								</p>

								<span
									className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusBadgeClass(
										reservation.status,
									)}`}
								>
									{statusLabelMap[reservation.status] ?? reservation.status}
								</span>

								{reservation.isToday && (
									<span className="rounded-full bg-[#edf2ee] px-2 py-0.5 text-[10px] font-semibold text-[#315f40]">
										{u.today}
									</span>
								)}
							</div>

							<p className="mt-1 text-xs text-[#70736c]">
								<span
									className="font-mono text-[#6e7069]"
									title={reservation.id}
								>
									#{reservation.id.slice(0, 8)}
								</span>{" "}
								· {reservation.space}
							</p>
						</div>

						<div className="shrink-0 text-left sm:text-right">
							<span className="whitespace-nowrap text-xs font-medium text-[#20221f]">
								{reservation.schedule}
							</span>
						</div>
					</div>
				))}
			</div>
		</article>
	);
}
