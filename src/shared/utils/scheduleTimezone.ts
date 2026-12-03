/**
 * Timezone conversion utilities for availability slots and booking schedules.
 *
 * The backend stores `availableDate`/`bookingDate` + `startTime`/`endTime` as UTC
 * and compares `segments[].startAt`/`endAt` against `DateTime.UtcNow`.
 * These helpers convert between Vietnam time (UTC+7) and UTC (API).
 */

export const VIETNAM_TIME_ZONE = "Asia/Ho_Chi_Minh";
const VIETNAM_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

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

function formatVietnamDate(date: Date): string {
	const vietnamDate = new Date(date.getTime() + VIETNAM_UTC_OFFSET_MS);
	return formatDate(vietnamDate.getUTCFullYear(), vietnamDate.getUTCMonth() + 1, vietnamDate.getUTCDate());
}

export function parseUtcIsoDate(value: string): Date | null {
	const trimmed = value.trim();
	if (!trimmed) return null;
	const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed);
	const parsed = new Date(hasZone ? trimmed : `${trimmed}Z`);
	return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getVietnamDateString(date: Date = new Date()): string {
	return formatVietnamDate(date);
}

export function addDaysToDateString(date: string, days: number): string {
	const parts = parseDateParts(date);
	if (!parts) return date;
	const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
	return formatDate(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

export function getDateStringDayOfWeek(date: string): number | null {
	const parts = parseDateParts(date);
	if (!parts) return null;
	return new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
}

export function formatVietnamDateTime(
	value: string | Date,
	locale: Intl.LocalesArgument,
	options: Intl.DateTimeFormatOptions,
): string {
	const date = value instanceof Date ? value : parseUtcIsoDate(value);
	if (!date) return value instanceof Date ? "Invalid Date" : value;
	return new Intl.DateTimeFormat(locale, { ...options, timeZone: VIETNAM_TIME_ZONE }).format(date);
}

export function formatVietnamDateOnly(
	value: string,
	locale: Intl.LocalesArgument,
	options: Intl.DateTimeFormatOptions,
): string {
	const parts = parseDateParts(value);
	if (!parts) return value;
	const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
	return new Intl.DateTimeFormat(locale, { ...options, timeZone: VIETNAM_TIME_ZONE }).format(date);
}

export function utcIsoToLocalParts(value: string): {
	date: string;
	time: string;
	timeWithSeconds: string;
} | null {
	const parsed = parseUtcIsoDate(value);
	if (!parsed) return null;
	const vietnamDate = new Date(parsed.getTime() + VIETNAM_UTC_OFFSET_MS);
	return {
		date: formatDate(vietnamDate.getUTCFullYear(), vietnamDate.getUTCMonth() + 1, vietnamDate.getUTCDate()),
		time: formatTime(vietnamDate.getUTCHours(), vietnamDate.getUTCMinutes(), vietnamDate.getUTCSeconds(), false),
		timeWithSeconds: formatTime(vietnamDate.getUTCHours(), vietnamDate.getUTCMinutes(), vietnamDate.getUTCSeconds(), true),
	};
}

export function formatDisplayDate(value: string): string {
	const parts = parseDateParts(value);
	if (parts && parts.month >= 1 && parts.month <= 12) {
		return `${SHORT_MONTHS[parts.month - 1]} ${pad2(parts.day)}, ${parts.year}`;
	}
	const local = utcIsoToLocalParts(value);
	if (local) return formatDisplayDate(local.date);
	return value;
}

export function formatDisplayDateTime(value: string | Date): string {
	const iso = value instanceof Date ? value.toISOString() : value;
	const local = utcIsoToLocalParts(iso);
	if (!local) return value instanceof Date ? "Invalid Date" : value;
	return `${formatDisplayDate(local.date)}, ${local.time}`;
}

export function formatDisplayDateTimeRange(date: string, startTime: string, endTime: string): string {
	const formattedDate = formatDisplayDate(date);
	const start = startTime.slice(0, 5);
	const end = endTime.slice(0, 5);
	return `${formattedDate}, ${start} - ${end}`;
}

export function formatUtcIsoWindowLocal(startAt: string, endAt: string): string {
	const start = utcIsoToLocalParts(startAt);
	const end = utcIsoToLocalParts(endAt);
	if (!start || !end) return `${startAt} - ${endAt}`;
	return start.date === end.date
		? `${formatDisplayDate(start.date)}, ${start.time} - ${end.time}`
		: `${formatDisplayDate(start.date)}, ${start.time} - ${formatDisplayDate(end.date)}, ${end.time}`;
}

/**
 * Converts a Vietnam date + time range into UTC for sending to the backend.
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

	const startLocal = new Date(Date.UTC(d.year, d.month - 1, d.day, s.hour, s.minute, s.second) - VIETNAM_UTC_OFFSET_MS);
	const endLocal = new Date(Date.UTC(d.year, d.month - 1, d.day, e.hour, e.minute, e.second) - VIETNAM_UTC_OFFSET_MS);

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
 * Converts a UTC date + time range received from the backend into Vietnam time.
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

	const startVietnam = new Date(startUtc.getTime() + VIETNAM_UTC_OFFSET_MS);
	const endVietnam = new Date(endUtc.getTime() + VIETNAM_UTC_OFFSET_MS);
	return {
		date: formatDate(startVietnam.getUTCFullYear(), startVietnam.getUTCMonth() + 1, startVietnam.getUTCDate()),
		startTime: formatTime(
			startVietnam.getUTCHours(),
			startVietnam.getUTCMinutes(),
			startVietnam.getUTCSeconds(),
			s.hasSeconds,
		),
		endTime: formatTime(
			endVietnam.getUTCHours(),
			endVietnam.getUTCMinutes(),
			endVietnam.getUTCSeconds(),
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

	const startLocal = new Date(Date.UTC(fromParts.year, fromParts.month - 1, fromParts.day, 0, 0, 0) - VIETNAM_UTC_OFFSET_MS);
	const endLocal = new Date(Date.UTC(toParts.year, toParts.month - 1, toParts.day, 23, 59, 59) - VIETNAM_UTC_OFFSET_MS);

	return {
		fromDate: formatUtcDate(startLocal),
		toDate: formatUtcDate(endLocal),
	};
}

export function vietnamDateTimeInputToUtcIso(value: string): string {
	const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
	if (!match) throw new Error("Invalid Vietnam date and time.");
	const [, year, month, day, hour, minute, second = "0"] = match;
	const utc = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second))
		- VIETNAM_UTC_OFFSET_MS;
	return new Date(utc).toISOString();
}

export function utcIsoToVietnamDateTimeInput(value: string): string | null {
	const parsed = parseUtcIsoDate(value);
	if (!parsed) return null;
	const vietnamDate = new Date(parsed.getTime() + VIETNAM_UTC_OFFSET_MS);
	return `${formatDate(vietnamDate.getUTCFullYear(), vietnamDate.getUTCMonth() + 1, vietnamDate.getUTCDate())}T${formatTime(vietnamDate.getUTCHours(), vietnamDate.getUTCMinutes(), 0, false)}`;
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
