import type { OperatingHours } from "./types";

export type DayKey =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";

export type OperatingHoursRule = {
  id: string;
  days: DayKey[];
  startTime: string;
  endTime: string;
};

export type DayTimeWindow = {
  startTime: string;
  endTime: string;
};

export type DayScheduleMap = Partial<Record<number, DayTimeWindow>>;

export const OPERATING_DAYS: Array<{
  key: DayKey;
  short: string;
  dayOfWeek: number;
}> = [
  { key: "monday", short: "Mon", dayOfWeek: 1 },
  { key: "tuesday", short: "Tue", dayOfWeek: 2 },
  { key: "wednesday", short: "Wed", dayOfWeek: 3 },
  { key: "thursday", short: "Thu", dayOfWeek: 4 },
  { key: "friday", short: "Fri", dayOfWeek: 5 },
  { key: "saturday", short: "Sat", dayOfWeek: 6 },
  { key: "sunday", short: "Sun", dayOfWeek: 0 },
];

const DAY_TOKEN_TO_KEY: Record<string, DayKey> = {
  mon: "monday",
  monday: "monday",
  tue: "tuesday",
  tues: "tuesday",
  tuesday: "tuesday",
  wed: "wednesday",
  wednesday: "wednesday",
  thu: "thursday",
  thur: "thursday",
  thurs: "thursday",
  thursday: "thursday",
  fri: "friday",
  friday: "friday",
  sat: "saturday",
  saturday: "saturday",
  sun: "sunday",
  sunday: "sunday",
};

const DAY_KEY_TO_DOW: Record<DayKey, number> = {
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
  sunday: 0,
};

const DOW_TO_DAY_KEY: Record<number, DayKey> = {
  0: "sunday",
  1: "monday",
  2: "tuesday",
  3: "wednesday",
  4: "thursday",
  5: "friday",
  6: "saturday",
};

const DAY_KEY_ORDER: DayKey[] = OPERATING_DAYS.map((d) => d.key);

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function parseTimeRangeText(text: string): DayTimeWindow | null {
  const match = text.match(
    /(\d{1,2})(?::(\d{2}))?\s*h?\s*[-–to]+\s*(\d{1,2})(?::(\d{2}))?\s*h?/i,
  );
  if (!match) return null;
  const sh = Number(match[1]);
  const sm = Number(match[2] ?? 0);
  const eh = Number(match[3]);
  const em = Number(match[4] ?? 0);
  if (
    Number.isNaN(sh) ||
    Number.isNaN(sm) ||
    Number.isNaN(eh) ||
    Number.isNaN(em)
  ) {
    return null;
  }
  if (sh < 0 || sh > 23 || sm < 0 || sm > 59 || eh < 0 || eh > 24 || em < 0 || em > 59) {
    return null;
  }
  if (eh === 24 && em > 0) return null;
  const startTime = `${pad2(sh)}:${pad2(sm)}`;
  const endTime = `${pad2(eh)}:${pad2(em)}`;
  if (endTime <= startTime) return null;
  return { startTime, endTime };
}

function parseDayTokensFromSegment(prefix: string): DayKey[] {
  const lower = prefix.toLowerCase();
  const matchedTokens = [
    ...lower.matchAll(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues|tue|wed|thurs|thur|thu|fri|sat|sun)\b/g),
  ];
  if (matchedTokens.length === 0) return [];

  // Exact 2 tokens joined by a range dash like "Mon-Fri" (not "Mon-Wed-Fri")
  if (
    matchedTokens.length === 2 &&
    /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues|tue|wed|thurs|thur|thu|fri|sat|sun)\s*[-–]\s*(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues|tue|wed|thurs|thur|thu|fri|sat|sun)\b/i.test(
      lower,
    )
  ) {
    const startKey = DAY_TOKEN_TO_KEY[matchedTokens[0][1]];
    const endKey = DAY_TOKEN_TO_KEY[matchedTokens[1][1]];
    if (startKey && endKey) {
      const result: DayKey[] = [];
      let idx = DAY_KEY_ORDER.indexOf(startKey);
      const endIdx = DAY_KEY_ORDER.indexOf(endKey);
      while (idx !== -1) {
        result.push(DAY_KEY_ORDER[idx]);
        if (idx === endIdx) break;
        idx = (idx + 1) % 7;
      }
      return result;
    }
  }

  // Otherwise treat each mentioned day token as an explicit day (handles "Mon-Wed-Fri", "Mon, Wed, Fri", "Sun")
  const unique = new Set<DayKey>();
  for (const match of matchedTokens) {
    const key = DAY_TOKEN_TO_KEY[match[1]];
    if (key) unique.add(key);
  }
  return DAY_KEY_ORDER.filter((key) => unique.has(key));
}

function parseStructuredObject(obj: Record<string, unknown>): DayScheduleMap {
  const map: DayScheduleMap = {};
  for (const [rawKey, rawVal] of Object.entries(obj)) {
    if (!rawVal) continue;
    const normalizedKey = DAY_TOKEN_TO_KEY[rawKey.trim().toLowerCase()];
    if (!normalizedKey) continue;
    const text = typeof rawVal === "string" ? rawVal : JSON.stringify(rawVal);
    const window = parseTimeRangeText(text);
    if (window) {
      map[DAY_KEY_TO_DOW[normalizedKey]] = window;
    }
  }
  return map;
}

/**
 * Parses OperatingHours (JSON object, JSON string, or legacy free-text like
 * "Mon-Wed-Fri: 9h-18h, Tue-Thu-Sat: 8h-15h, Sun: 10h-20h") into a per-day map
 * keyed by JS dayOfWeek (0 = Sun .. 6 = Sat).
 */
export function parseOperatingHoursToDaySchedule(raw?: unknown): DayScheduleMap {
  if (!raw) return {};

  if (typeof raw === "object" && !Array.isArray(raw)) {
    return parseStructuredObject(raw as Record<string, unknown>);
  }

  if (typeof raw !== "string") return {};
  const trimmed = raw.trim();
  if (!trimmed) return {};

  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parseStructuredObject(parsed as Record<string, unknown>);
      }
    } catch {
      // Fall through to free-text parsing
    }
  }

  const map: DayScheduleMap = {};
  const segments = trimmed
    .split(/[;|\n]+|,(?=\s*(?:mon|tue|wed|thu|fri|sat|sun))/i)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const segment of segments) {
    const window = parseTimeRangeText(segment);
    if (!window) continue;
    const colonIdx = segment.indexOf(":");
    const dayPrefix = colonIdx >= 0 ? segment.slice(0, colonIdx) : segment;
    const dayKeys = parseDayTokensFromSegment(dayPrefix);
    if (dayKeys.length > 0) {
      for (const key of dayKeys) {
        map[DAY_KEY_TO_DOW[key]] = window;
      }
    } else if (segments.length === 1) {
      // Single time range without explicit days -> apply to all 7 days
      for (const key of DAY_KEY_ORDER) {
        map[DAY_KEY_TO_DOW[key]] = window;
      }
    }
  }

  return map;
}

/**
 * Groups per-day operating hours with identical start/end times into compact rules
 * for the Schedule Rule Builder UI.
 */
export function parseOperatingHoursToRules(raw?: unknown): OperatingHoursRule[] {
  const schedule = parseOperatingHoursToDaySchedule(raw);
  const groups = new Map<string, { days: DayKey[]; startTime: string; endTime: string }>();

  for (const day of OPERATING_DAYS) {
    const window = schedule[day.dayOfWeek];
    if (!window) continue;
    const sig = `${window.startTime}-${window.endTime}`;
    const existing = groups.get(sig);
    if (existing) {
      existing.days.push(day.key);
    } else {
      groups.set(sig, {
        days: [day.key],
        startTime: window.startTime,
        endTime: window.endTime,
      });
    }
  }

  return [...groups.values()].map((group, idx) => ({
    id: `rule-${idx}-${group.days.join("-")}`,
    days: group.days,
    startTime: group.startTime,
    endTime: group.endTime,
  }));
}

/**
 * Serializes schedule rules into a compact JSON string of the 7-day OperatingHours
 * map (e.g. {"monday":"09:00-18:00",...}) so backend string storage and Bulk Generate
 * work cleanly without fragile text parsing.
 */
export function serializeOperatingHoursRules(rules: OperatingHoursRule[]): string {
  const obj: OperatingHours = {};
  for (const rule of rules) {
    if (!rule.days.length || !rule.startTime || !rule.endTime) continue;
    if (rule.endTime <= rule.startTime) continue;
    const range = `${rule.startTime.slice(0, 5)}-${rule.endTime.slice(0, 5)}`;
    for (const day of rule.days) {
      obj[day] = range;
    }
  }
  const ordered: OperatingHours = {};
  for (const day of DAY_KEY_ORDER) {
    if (obj[day]) ordered[day] = obj[day];
  }
  return Object.keys(ordered).length > 0 ? JSON.stringify(ordered) : "";
}

function formatDayGroupLabel(days: DayKey[]): string {
  const sorted = DAY_KEY_ORDER.filter((k) => days.includes(k));
  const shorts = sorted.map(
    (k) => OPERATING_DAYS.find((d) => d.key === k)?.short ?? k,
  );
  return shorts.join(", ");
}

/**
 * Formats any OperatingHours representation into a clean human-readable summary,
 * grouping days with identical hours (e.g. "Mon, Wed, Fri: 09:00 - 18:00 · Sun: 10:00 - 20:00").
 */
export function formatOperatingHoursSummary(raw?: unknown): string | null {
  const rules = parseOperatingHoursToRules(raw);
  if (rules.length > 0) {
    return rules
      .map(
        (rule) =>
          `${formatDayGroupLabel(rule.days)}: ${rule.startTime} - ${rule.endTime}`,
      )
      .join(" | ");
  }
  if (typeof raw === "string" && raw.trim()) return raw.trim();
  return null;
}

export function dayOfWeekToShortLabel(dayOfWeek: number): string {
  const key = DOW_TO_DAY_KEY[dayOfWeek];
  return OPERATING_DAYS.find((d) => d.key === key)?.short ?? "";
}
