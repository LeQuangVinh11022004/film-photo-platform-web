/**
 * Timezone conversion utilities for availability slots and booking schedules.
 *
 * The backend stores `availableDate`/`bookingDate` + `startTime`/`endTime` as UTC
 * and compares `segments[].startAt`/`endAt` against `DateTime.UtcNow`.
 * These helpers convert between the user's local timezone (UI) and UTC (API).
 */

type TimeParts = {
	hour: number;
	minute: number;
	second: number;
	hasSeconds: boolean;
};

type DateParts = {
	year: number;
	month: number;
	day: number;
};

function pad2(value: number): string {
	return String(value).padStart(2, "0");
}

function parseDateParts(date: string): DateParts | null {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
	if (!match) return null;
	return {
		year: Number(match[1]),
		month: Number(match[2]),
		day: Number(match[3]),
	};
}

function parseTimeParts(time: string): TimeParts | null {
	const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(time.trim());
	if (!match) return null;
	return {
		hour: Number(match[1]),
		minute: Number(match[2]),
		second: match[3] ? Number(match[3]) : 0,
		hasSeconds: Boolean(match[3]),
	};
}

function formatDate(year: number, month: number, day: number): string {
	return `${year}-${pad2(month)}-${pad2(day)}`;
}

function formatTime(hour: number, minute: number, second: number, includeSeconds: boolean): string {
	return includeSeconds
		? `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`
		: `${pad2(hour)}:${pad2(minute)}`;
}

function formatUtcDate(date: Date): string {
	return formatDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

function formatLocalDate(date: Date): string {
	return formatDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

export function parseUtcIsoDate(value: string): Date | null {
	const trimmed = value.trim();
	if (!trimmed) return null;
	const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed);
	const parsed = new Date(hasZone ? trimmed : `${trimmed}Z`);
	return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function utcIsoToLocalParts(value: string): {
	date: string;
	time: string;
	timeWithSeconds: string;
} | null {
	const parsed = parseUtcIsoDate(value);
	if (!parsed) return null;
	return {
		date: formatLocalDate(parsed),
		time: formatTime(parsed.getHours(), parsed.getMinutes(), parsed.getSeconds(), false),
		timeWithSeconds: formatTime(parsed.getHours(), parsed.getMinutes(), parsed.getSeconds(), true),
	};
}

export function formatUtcIsoWindowLocal(startAt: string, endAt: string): string {
	const start = utcIsoToLocalParts(startAt);
	const end = utcIsoToLocalParts(endAt);
	if (!start || !end) return `${startAt} – ${endAt}`;
	return start.date === end.date
		? `${start.date} · ${start.time} – ${end.time}`
		: `${start.date} ${start.time} – ${end.date} ${end.time}`;
}

/**
 * Converts a local date + time range into UTC for sending to the backend.
 * Throws an error if the converted range crosses UTC midnight on a single-date API.
 */
export function localSlotToUtc(
	date: string,
	startTime: string,
	endTime: string,
): { date: string; startTime: string; endTime: string } {
	const d = parseDateParts(date);
	const s = parseTimeParts(startTime);
	const e = parseTimeParts(endTime);
	if (!d || !s || !e) {
		return { date, startTime, endTime };
	}

	const startLocal = new Date(d.year, d.month - 1, d.day, s.hour, s.minute, s.second);
	const endLocal = new Date(d.year, d.month - 1, d.day, e.hour, e.minute, e.second);

	const utcStartDate = formatUtcDate(startLocal);
	const utcEndDate = formatUtcDate(endLocal);
	if (utcStartDate !== utcEndDate) {
		throw new Error(
			"This time range crosses UTC midnight. Please split it into two slots around 07:00 local time.",
		);
	}

	return {
		date: utcStartDate,
		startTime: formatTime(
			startLocal.getUTCHours(),
			startLocal.getUTCMinutes(),
			startLocal.getUTCSeconds(),
			s.hasSeconds,
		),
		endTime: formatTime(
			endLocal.getUTCHours(),
			endLocal.getUTCMinutes(),
			endLocal.getUTCSeconds(),
			e.hasSeconds,
		),
	};
}

/**
 * Converts a UTC date + time range received from the backend into the user's local timezone.
 */
export function utcSlotToLocal(
	date: string,
	startTime: string,
	endTime: string,
): { date: string; startTime: string; endTime: string } {
	const d = parseDateParts(date);
	const s = parseTimeParts(startTime);
	const e = parseTimeParts(endTime);
	if (!d || !s || !e) {
		return { date, startTime, endTime };
	}

	const startUtc = new Date(Date.UTC(d.year, d.month - 1, d.day, s.hour, s.minute, s.second));
	const endUtc = new Date(Date.UTC(d.year, d.month - 1, d.day, e.hour, e.minute, e.second));

	return {
		date: formatLocalDate(startUtc),
		startTime: formatTime(
			startUtc.getHours(),
			startUtc.getMinutes(),
			startUtc.getSeconds(),
			s.hasSeconds,
		),
		endTime: formatTime(
			endUtc.getHours(),
			endUtc.getMinutes(),
			endUtc.getSeconds(),
			e.hasSeconds,
		),
	};
}

/**
 * Expands a local `[fromDate, toDate]` query range to the UTC date range
 * that covers `[fromDate 00:00:00 local, toDate 23:59:59 local]`.
 */
export function expandLocalDateRangeToUtcQuery(
	fromDate?: string,
	toDate?: string,
): { fromDate?: string; toDate?: string } {
	if (!fromDate || !toDate || fromDate > toDate) return {};
	const fromParts = parseDateParts(fromDate);
	const toParts = parseDateParts(toDate);
	if (!fromParts || !toParts) return { fromDate, toDate };

	const startLocal = new Date(fromParts.year, fromParts.month - 1, fromParts.day, 0, 0, 0);
	const endLocal = new Date(toParts.year, toParts.month - 1, toParts.day, 23, 59, 59);

	return {
		fromDate: formatUtcDate(startLocal),
		toDate: formatUtcDate(endLocal),
	};
}

export function convertAvailabilityRequestToUtc<
	T extends { availableDate: string; startTime: string; endTime: string },
>(input: T): T {
	const converted = localSlotToUtc(input.availableDate, input.startTime, input.endTime);
	return {
		...input,
		availableDate: converted.date,
		startTime: converted.startTime,
		endTime: converted.endTime,
	};
}

export function convertAvailabilityFromUtc<
	T extends { availableDate: string; startTime: string; endTime: string },
>(item: T): T {
	const converted = utcSlotToLocal(item.availableDate, item.startTime, item.endTime);
	return {
		...item,
		availableDate: converted.date,
		startTime: converted.startTime,
		endTime: converted.endTime,
	};
}

export function convertBookingFromUtc<
	T extends { bookingDate: string; startTime: string; endTime: string },
>(booking: T): T {
	const converted = utcSlotToLocal(booking.bookingDate, booking.startTime, booking.endTime);
	return {
		...booking,
		bookingDate: converted.date,
		startTime: converted.startTime,
		endTime: converted.endTime,
	};
}
