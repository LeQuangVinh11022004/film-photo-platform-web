"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import axios from "axios";
import { Calendar, Clock, Layers, Pencil, RefreshCw, Trash2, X } from "lucide-react";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { Button } from "@/shared/components/Button";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import {
    addError,
    dateError,
    numberError,
    timeRangeError,
    validationMessage,
} from "@/shared/utils/validation";
import {
    createMyProviderSpaceAvailability,
    deleteMyProviderSpaceAvailability,
    listMyProviderSpaceAvailability,
    updateMyProviderSpaceAvailability,
} from "../api";
import type {
    ProviderSpace,
    ProviderSpaceAvailability,
    ProviderSpaceAvailabilityRequest,
} from "../types";
import {
    dayOfWeekToShortLabel,
    formatOperatingHoursSummary,
    parseOperatingHoursToDaySchedule,
    type DayScheduleMap,
} from "../operatingHours";
import {
    addDaysToDateString,
    formatDisplayDate,
    getDateStringDayOfWeek,
} from "@/shared/utils/scheduleTimezone";

type Props = {
    space: ProviderSpace | null;
    isOpen: boolean;
    onClose: () => void;
};

type AvailabilityFormMode = "single" | "bulk";

type BulkAvailabilityConfig = {
    startDate: string;
    endDate: string;
    startTime: string;
    endTime: string;
    slotSizingMode: "slotsPerDay" | "fixedDuration";
    slotsPerDay: number;
    slotDurationMinutes: number;
    breakMinutes: number;
    roundToMinutes: number;
    status: ProviderSpaceAvailabilityRequest["status"];
    usePerDayOperatingHours: boolean;
    skipNonOperatingDays: boolean;
    skipExistingSlots: boolean;
};

const fieldClassName =
    "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

const blankAvailability: ProviderSpaceAvailabilityRequest = {
    availableDate: "",
    startTime: "09:00",
    endTime: "17:00",
    status: "AVAILABLE",
    price: null,
};

function errorMessage(error: unknown) {
    if (axios.isAxiosError(error)) {
        const data = error.response?.data as { message?: string } | undefined;
        return (
            data?.message ??
            (error.response
                ? "The request failed. Please try again."
                : "Cannot reach the backend. Check that the API is running.")
        );
    }
    if (error instanceof Error) return error.message;
    return "Something went wrong. Please try again.";
}

function displayTime(value: string) {
    return value.slice(0, 5);
}

function statusTone(status: string | undefined | null) {
    const normalized = (status ?? "").toUpperCase();
    if (normalized === "AVAILABLE") return "bg-[#e5f0e8] text-[#39724b]";
    if (normalized === "BLOCKED" || normalized === "CLOSED") return "bg-[#f5e4e1] text-[#a34d42]";
    return "bg-[#f8edd9] text-[#93651e]";
}

function parseTimeToMinutes(hhmm: string): number | null {
    const [h, m] = hhmm.split(":").map(Number);
    if ([h, m].some(Number.isNaN)) return null;
    return h * 60 + m;
}

function minutesToHHMM(totalMinutes: number): string {
    const clamped = Math.max(0, Math.min(24 * 60, totalMinutes));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function ceilToThousand(amount: number): number {
    if (amount <= 0) return 0;
    const normalized = Math.round(amount * 100) / 100;
    return Math.ceil(normalized / 1000) * 1000;
}

function calculateSlotPrice(startTime: string, endTime: string, hourlyRate?: number | null): number | null {
    if (hourlyRate == null || !startTime || !endTime) return null;

    const startMinutes = parseTimeToMinutes(startTime);
    const endMinutes = parseTimeToMinutes(endTime);
    if (startMinutes == null || endMinutes == null) return null;

    const durationMinutes = endMinutes - startMinutes;
    if (durationMinutes <= 0) return null;

    return ceilToThousand((durationMinutes / 60) * hourlyRate);
}

function buildSlotsForDayWindow(
    dayStart: number,
    dayEnd: number,
    config: BulkAvailabilityConfig,
    hourlyRate: number | null | undefined,
    minSlotDurationMinutes = 15,
): {
    slots: Array<{ startTime: string; endTime: string; price: number | null; minutes: number }>;
    belowMinDurationMinutes?: number;
} {
    const result: Array<{ startTime: string; endTime: string; price: number | null; minutes: number }> = [];
    if (dayEnd <= dayStart) return { slots: result };

    if (config.slotSizingMode === "fixedDuration") {
        const slotMinutes = config.slotDurationMinutes;
        if (slotMinutes < minSlotDurationMinutes) {
            return { slots: result, belowMinDurationMinutes: slotMinutes };
        }
        const slotPrice = hourlyRate == null ? null : ceilToThousand((slotMinutes / 60) * hourlyRate);
        let cursor = dayStart;
        while (cursor + slotMinutes <= dayEnd) {
            result.push({
                startTime: minutesToHHMM(cursor),
                endTime: minutesToHHMM(cursor + slotMinutes),
                price: slotPrice,
                minutes: slotMinutes,
            });
            cursor += slotMinutes + config.breakMinutes;
        }
        return { slots: result };
    }

    const totalBreak = (config.slotsPerDay - 1) * config.breakMinutes;
    const usableMinutes = dayEnd - dayStart - totalBreak;
    if (usableMinutes <= 0) return { slots: result };

    let slotMinutes = Math.floor(usableMinutes / config.slotsPerDay);
    if (config.roundToMinutes > 0) {
        slotMinutes = Math.floor(slotMinutes / config.roundToMinutes) * config.roundToMinutes;
    }
    if (slotMinutes <= 0) return { slots: result };
    if (slotMinutes < minSlotDurationMinutes) {
        return { slots: result, belowMinDurationMinutes: slotMinutes };
    }

    const slotPrice = hourlyRate == null ? null : ceilToThousand((slotMinutes / 60) * hourlyRate);
    for (let i = 0; i < config.slotsPerDay; i++) {
        const slotStartMin = dayStart + i * (slotMinutes + config.breakMinutes);
        const slotEndMin = slotStartMin + slotMinutes;
        if (slotEndMin > dayEnd) break;
        result.push({
            startTime: minutesToHHMM(slotStartMin),
            endTime: minutesToHHMM(slotEndMin),
            price: slotPrice,
            minutes: slotMinutes,
        });
    }
    return { slots: result };
}

function buildBulkAvailabilitySlots(
    config: BulkAvailabilityConfig,
    hourlyRate: number | null | undefined,
    daySchedule: DayScheduleMap,
    existingSlotKeys: Set<string>,
    minBookingHours?: number | null,
): {
    slots: ProviderSpaceAvailabilityRequest[];
    dayGroupPreviews: Array<{
        daysLabel: string;
        windowLabel: string;
        slots: Array<{ startTime: string; endTime: string }>;
    }>;
    matchedDaysCount: number;
    skippedDuplicatesCount: number;
    error?: string;
} {
    const emptyResult = {
        slots: [],
        dayGroupPreviews: [],
        matchedDaysCount: 0,
        skippedDuplicatesCount: 0,
    };

    const validMinBookingHours =
        minBookingHours != null && Number.isFinite(minBookingHours) && minBookingHours > 0
            ? minBookingHours
            : null;
    const minSlotDurationMinutes =
        validMinBookingHours != null ? Math.max(15, Math.round(validMinBookingHours * 60)) : 15;

    if (!config.startDate || !config.endDate) {
        return { ...emptyResult, error: "Please select both start date and end date." };
    }
    if (config.endDate < config.startDate) {
        return { ...emptyResult, error: "End date must be on or after start date." };
    }
    if (config.slotSizingMode === "slotsPerDay") {
        if (!Number.isInteger(config.slotsPerDay) || config.slotsPerDay < 1) {
            return { ...emptyResult, error: "Slots per day must be at least 1." };
        }
    } else if (!Number.isInteger(config.slotDurationMinutes) || config.slotDurationMinutes < minSlotDurationMinutes) {
        return {
            ...emptyResult,
            error:
                validMinBookingHours != null
                    ? `Slot duration must be at least ${minSlotDurationMinutes} minutes (${validMinBookingHours}h minimal booking hours).`
                    : "Slot duration must be at least 15 minutes.",
        };
    }
    if (config.breakMinutes < 0 || Number.isNaN(config.breakMinutes)) {
        return { ...emptyResult, error: "Break duration cannot be negative." };
    }

    const hasSchedule = Object.keys(daySchedule).length > 0;
    const usePerDay = config.usePerDayOperatingHours && hasSchedule;

    if (!usePerDay) {
        const manualStart = parseTimeToMinutes(config.startTime);
        const manualEnd = parseTimeToMinutes(config.endTime);
        if (manualStart == null || manualEnd == null || manualEnd <= manualStart) {
            return { ...emptyResult, error: "End time must be later than start time." };
        }
        const sample = buildSlotsForDayWindow(
            manualStart,
            manualEnd,
            config,
            hourlyRate,
            minSlotDurationMinutes,
        );
        if (sample.belowMinDurationMinutes != null) {
            return {
                ...emptyResult,
                error:
                    validMinBookingHours != null
                        ? `Calculated slot duration (${sample.belowMinDurationMinutes} min) is below the space's minimal booking hours (${validMinBookingHours}h / ${minSlotDurationMinutes} min). Reduce slots per day or break duration.`
                        : `Calculated slot duration (${sample.belowMinDurationMinutes} min) is below the minimum of ${minSlotDurationMinutes} minutes.`,
            };
        }
        if (sample.slots.length === 0) {
            return {
                ...emptyResult,
                error: "Operating hours are too short for the requested slot configuration.",
            };
        }
    }

    const slots: ProviderSpaceAvailabilityRequest[] = [];
    let matchedDaysCount = 0;
    let skippedDuplicatesCount = 0;
    let lowestBelowMinDuration: number | null = null;

    const previewGroups = new Map<
        string,
        { dayNums: Set<number>; windowLabel: string; slots: Array<{ startTime: string; endTime: string }> }
    >();

    let dateStr = config.startDate;
    while (dateStr <= config.endDate) {
        const dayOfWeek = getDateStringDayOfWeek(dateStr);
        if (dayOfWeek !== null) {
            const scheduledWindow = daySchedule[dayOfWeek];
            let activeStart: string | null = null;
            let activeEnd: string | null = null;

            if (usePerDay) {
                if (scheduledWindow) {
                    activeStart = scheduledWindow.startTime;
                    activeEnd = scheduledWindow.endTime;
                }
            } else {
                const isOperatingDay = !config.skipNonOperatingDays || !hasSchedule || Boolean(scheduledWindow);
                if (isOperatingDay) {
                    activeStart = config.startTime;
                    activeEnd = config.endTime;
                }
            }

            if (activeStart && activeEnd) {
                const startMin = parseTimeToMinutes(activeStart);
                const endMin = parseTimeToMinutes(activeEnd);
                if (startMin != null && endMin != null && endMin > startMin) {
                    const built = buildSlotsForDayWindow(
                        startMin,
                        endMin,
                        config,
                        hourlyRate,
                        minSlotDurationMinutes,
                    );
                    if (built.belowMinDurationMinutes != null) {
                        lowestBelowMinDuration =
                            lowestBelowMinDuration == null
                                ? built.belowMinDurationMinutes
                                : Math.min(lowestBelowMinDuration, built.belowMinDurationMinutes);
                    }
                    const daySlots = built.slots;
                    if (daySlots.length > 0) {
                        matchedDaysCount += 1;
                        const windowLabel = `${activeStart} - ${activeEnd}`;
                        const groupKey = `${windowLabel}|${daySlots.map((s) => `${s.startTime}-${s.endTime}`).join(",")}`;
                        const existingGroup = previewGroups.get(groupKey);
                        if (existingGroup) {
                            existingGroup.dayNums.add(dayOfWeek);
                        } else {
                            previewGroups.set(groupKey, {
                                dayNums: new Set([dayOfWeek]),
                                windowLabel,
                                slots: daySlots.map((s) => ({ startTime: s.startTime, endTime: s.endTime })),
                            });
                        }

                        for (const slot of daySlots) {
                            const key = `${dateStr}|${slot.startTime}|${slot.endTime}`;
                            if (config.skipExistingSlots && existingSlotKeys.has(key)) {
                                skippedDuplicatesCount += 1;
                                continue;
                            }
                            slots.push({
                                availableDate: dateStr,
                                startTime: slot.startTime,
                                endTime: slot.endTime,
                                status: config.status,
                                price: slot.price,
                            });
                        }
                    }
                }
            }
        }
        dateStr = addDaysToDateString(dateStr, 1);
    }

    if (matchedDaysCount === 0) {
        if (lowestBelowMinDuration != null) {
            return {
                ...emptyResult,
                error:
                    validMinBookingHours != null
                        ? `Calculated slot duration (${lowestBelowMinDuration} min) is below the space's minimal booking hours (${validMinBookingHours}h / ${minSlotDurationMinutes} min). Reduce slots per day or break duration.`
                        : `Calculated slot duration (${lowestBelowMinDuration} min) is below the minimum of ${minSlotDurationMinutes} minutes.`,
            };
        }
        return {
            ...emptyResult,
            error: "No operating days in the selected date range fit the requested slot configuration.",
        };
    }

    const dayOrder = [1, 2, 3, 4, 5, 6, 0];
    const dayGroupPreviews = [...previewGroups.values()].map((group) => ({
        daysLabel: dayOrder
            .filter((d) => group.dayNums.has(d))
            .map(dayOfWeekToShortLabel)
            .join(", "),
        windowLabel: group.windowLabel,
        slots: group.slots,
    }));

    return {
        slots,
        dayGroupPreviews,
        matchedDaysCount,
        skippedDuplicatesCount,
    };
}

export function ProviderSpaceAvailabilityModal({ space, isOpen, onClose }: Props) {
    const revalidationVersion = useApiRevalidationVersion();
    const daySchedule = useMemo(
        () => parseOperatingHoursToDaySchedule(space?.details?.operatingHours),
        [space?.details?.operatingHours],
    );
    const hasDaySchedule = Object.keys(daySchedule).length > 0;
    const firstScheduledWindow = useMemo(() => {
        for (const dow of [1, 2, 3, 4, 5, 6, 0]) {
            if (daySchedule[dow]) return daySchedule[dow];
        }
        return undefined;
    }, [daySchedule]);

    const [availability, setAvailability] = useState<ProviderSpaceAvailability[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [formMode, setFormMode] = useState<AvailabilityFormMode>("single");

    const [form, setForm] = useState<ProviderSpaceAvailabilityRequest>(() => {
        const startTime = firstScheduledWindow?.startTime ?? blankAvailability.startTime;
        const endTime = firstScheduledWindow?.endTime ?? blankAvailability.endTime;
        return {
            ...blankAvailability,
            startTime,
            endTime,
            price: calculateSlotPrice(startTime, endTime, space?.hourlyRate),
        };
    });

    const minBookingHours =
        space?.minBookingHours != null &&
        Number.isFinite(space.minBookingHours) &&
        space.minBookingHours > 0
            ? space.minBookingHours
            : null;
    const minSlotDurationMinutes =
        minBookingHours != null ? Math.max(15, Math.round(minBookingHours * 60)) : 15;

    const [bulkConfig, setBulkConfig] = useState<BulkAvailabilityConfig>(() => ({
        startDate: "",
        endDate: "",
        startTime: firstScheduledWindow?.startTime ?? "09:00",
        endTime: firstScheduledWindow?.endTime ?? "17:00",
        slotSizingMode: "fixedDuration",
        slotsPerDay: 2,
        slotDurationMinutes: Math.max(120, minSlotDurationMinutes),
        breakMinutes: 30,
        roundToMinutes: 15,
        status: "AVAILABLE",
        usePerDayOperatingHours: hasDaySchedule,
        skipNonOperatingDays: true,
        skipExistingSlots: true,
    }));

    useEffect(() => {
        setBulkConfig((current) =>
            current.slotDurationMinutes < minSlotDurationMinutes
                ? { ...current, slotDurationMinutes: minSlotDurationMinutes }
                : current,
        );
    }, [minSlotDurationMinutes]);

    const [editingAvailabilityId, setEditingAvailabilityId] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [bulkProgress, setBulkProgress] = useState<{ current: number; total: number } | null>(null);
    const [pendingDelete, setPendingDelete] = useState<ProviderSpaceAvailability | null>(null);
    const [deleteError, setDeleteError] = useState("");
    const [deleting, setDeleting] = useState(false);

    const dateRangeError =
        fromDate && toDate && fromDate > toDate
            ? "From date must be on or before To date."
            : "";

    const loadAvailability = useCallback(async () => {
        if (!space || dateRangeError) return;
        setLoading(true);
        setError("");
        try {
            const items = await listMyProviderSpaceAvailability(
                space.spaceId,
                fromDate && toDate ? { fromDate, toDate } : {},
            );
            setAvailability(items);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setLoading(false);
        }
    }, [space, fromDate, toDate, dateRangeError]);

    useEffect(() => {
        if (!isOpen || !space || dateRangeError) return;
        let cancelled = false;
        listMyProviderSpaceAvailability(
            space.spaceId,
            fromDate && toDate ? { fromDate, toDate } : {},
        )
            .then((items) => {
                if (!cancelled) {
                    setAvailability(items);
                    setError("");
                }
            })
            .catch((err: unknown) => {
                if (!cancelled) setError(errorMessage(err));
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [isOpen, space, fromDate, toDate, dateRangeError, revalidationVersion]);

    const displayedAvailability = useMemo(() => {
        return availability.filter((item) => {
            if (fromDate && item.availableDate < fromDate) return false;
            if (toDate && item.availableDate > toDate) return false;
            return true;
        });
    }, [availability, fromDate, toDate]);

    const existingSlotKeys = useMemo(() => {
        const keys = new Set<string>();
        for (const item of availability) {
            keys.add(`${item.availableDate}|${displayTime(item.startTime)}|${displayTime(item.endTime)}`);
        }
        return keys;
    }, [availability]);

    const bulkPreview = useMemo(
        () =>
            buildBulkAvailabilitySlots(
                bulkConfig,
                space?.hourlyRate,
                daySchedule,
                existingSlotKeys,
                minBookingHours,
            ),
        [bulkConfig, space?.hourlyRate, daySchedule, existingSlotKeys, minBookingHours],
    );

    if (!isOpen || !space) return null;

    const currentSpace = space;
    const formattedHourlyRate =
        currentSpace.hourlyRate == null ? "Not set" : `${currentSpace.hourlyRate.toLocaleString("vi-VN")} VND/h`;
    const formattedOperatingHours = formatOperatingHoursSummary(currentSpace.details?.operatingHours);

    function updateTimeRange(field: "startTime" | "endTime", value: string) {
        setForm((current) => {
            const next = { ...current, [field]: value };
            const autoPrice = calculateSlotPrice(next.startTime, next.endTime, currentSpace.hourlyRate);
            return {
                ...next,
                price: autoPrice ?? current.price,
            };
        });
    }

    async function reloadAvailability() {
        await loadAvailability();
    }

    function editAvailability(item: ProviderSpaceAvailability) {
        setFormMode("single");
        setNotice("");
        setEditingAvailabilityId(item.availabilityId);
        const normalizedStatus = item.status.toUpperCase();
        setForm({
            availableDate: item.availableDate,
            startTime: displayTime(item.startTime),
            endTime: displayTime(item.endTime),
            status:
                normalizedStatus === "BLOCKED"
                    ? "BLOCKED"
                    : normalizedStatus === "CLOSED"
                      ? "CLOSED"
                      : "AVAILABLE",
            price: item.price,
        });
    }

    function resetAvailabilityForm() {
        const startTime = firstScheduledWindow?.startTime ?? blankAvailability.startTime;
        const endTime = firstScheduledWindow?.endTime ?? blankAvailability.endTime;
        setForm({
            ...blankAvailability,
            startTime,
            endTime,
            price: calculateSlotPrice(startTime, endTime, currentSpace.hourlyRate),
        });
        setEditingAvailabilityId(null);
    }

    async function handleSaveAvailability(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const errors: Record<string, string> = {};
        addError(errors, "availableDate", dateError(form.availableDate, "Available date", { required: true }));
        addError(errors, "timeRange", timeRangeError(form.startTime, form.endTime));
        addError(errors, "status", ["AVAILABLE", "BLOCKED", "CLOSED"].includes(form.status) ? "" : "Select a valid status.");
        addError(errors, "price", numberError(form.price, "Price", { required: true, min: 0, max: 10000000000000000 }));
        const validationError = validationMessage(errors);
        if (validationError) {
            setError(validationError);
            return;
        }
        const normalizedForm: ProviderSpaceAvailabilityRequest = {
            ...form,
            price: form.price == null ? null : ceilToThousand(form.price),
        };
        setForm(normalizedForm);
        setSaving(true);
        setError("");
        setNotice("");
        try {
            if (editingAvailabilityId) {
                await updateMyProviderSpaceAvailability(currentSpace.spaceId, editingAvailabilityId, normalizedForm);
            } else {
                await createMyProviderSpaceAvailability(currentSpace.spaceId, normalizedForm);
            }
            resetAvailabilityForm();
            await reloadAvailability();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setSaving(false);
        }
    }

    async function handleBulkGenerateAvailability(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (bulkPreview.error || bulkPreview.slots.length === 0) return;

        setSaving(true);
        setError("");
        setNotice("");
        setBulkProgress({ current: 0, total: bulkPreview.slots.length });

        let createdCount = 0;
        try {
            for (let i = 0; i < bulkPreview.slots.length; i++) {
                await createMyProviderSpaceAvailability(currentSpace.spaceId, bulkPreview.slots[i]);
                createdCount += 1;
                setBulkProgress({ current: createdCount, total: bulkPreview.slots.length });
            }
            await reloadAvailability();
            setNotice(`Generated ${createdCount} availability slot${createdCount > 1 ? "s" : ""}.`);
        } catch (err) {
            if (createdCount > 0) {
                await reloadAvailability();
            }
            setError(
                createdCount > 0
                    ? `Created ${createdCount}/${bulkPreview.slots.length} slots before stopping: ${errorMessage(err)}`
                    : errorMessage(err),
            );
        } finally {
            setSaving(false);
            setBulkProgress(null);
        }
    }

    async function confirmDeleteAvailability() {
        if (!pendingDelete) return;
        setDeleting(true);
        setDeleteError("");
        try {
            await deleteMyProviderSpaceAvailability(currentSpace.spaceId, pendingDelete.availabilityId);
            if (editingAvailabilityId === pendingDelete.availabilityId) resetAvailabilityForm();
            setPendingDelete(null);
            await reloadAvailability();
        } catch (err) {
            setDeleteError(errorMessage(err));
        } finally {
            setDeleting(false);
        }
    }

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#171815]/40 p-3 sm:p-4"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="space-availability-title"
                className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#e0e0da] bg-white shadow-xl sm:max-h-[calc(100dvh-2rem)]"
            >
                <div className="flex shrink-0 items-start justify-between border-b border-[#eeeeea] px-6 py-4">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e5f0e8] px-2.5 py-0.5 text-xs font-semibold text-[#39724b]">
                                <Calendar size={12} />
                                Availability
                            </span>
                            <span className="text-xs text-[#64665f]">{currentSpace.type}</span>
                        </div>
                        <h2 id="space-availability-title" className="mt-1 text-xl font-bold text-[#20221f]">
                            {currentSpace.name}
                        </h2>
                        <p className="mt-0.5 text-xs text-[#64665f]">
                            ID: {currentSpace.spaceId} · Default Rate:{" "}
                            <span className="font-semibold text-[#343630]">{formattedHourlyRate}</span>
                            {currentSpace.capacity != null ? ` · Capacity: ${currentSpace.capacity} people` : ""}
                            {minBookingHours != null ? ` · Min booking: ${minBookingHours}h` : ""}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close space availability"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64665f] hover:bg-[#f0f0ec]"
                    >
                        <X size={18} />
                    </button>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
                    {(dateRangeError || error) && (
                        <p
                            role="alert"
                            className="mb-4 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-3.5 py-2.5 text-sm text-[#9c4339]"
                        >
                            {dateRangeError || error}
                        </p>
                    )}

                    {notice && (
                        <p className="mb-4 rounded-md border border-[#c6decb] bg-[#f1f7f2] px-3.5 py-2.5 text-sm text-[#2f603e]">
                            {notice}
                        </p>
                    )}

                    {/* Filter Bar */}
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e8e8e2] bg-[#fbfbf9] p-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                            <span className="text-xs font-semibold text-[#555750]">Filter range:</span>
                            <input
                                type="date"
                                value={fromDate}
                                onChange={(e) => setFromDate(e.target.value)}
                                aria-label="From date"
                                title="From date"
                                className="h-8 rounded-md border border-[#d8d8d1] bg-white px-2.5 text-xs text-[#343630] outline-none focus:border-[#39724b]"
                            />
                            <span className="text-xs text-[#64665f]">to</span>
                            <input
                                type="date"
                                value={toDate}
                                onChange={(e) => setToDate(e.target.value)}
                                aria-label="To date"
                                title="To date"
                                className="h-8 rounded-md border border-[#d8d8d1] bg-white px-2.5 text-xs text-[#343630] outline-none focus:border-[#39724b]"
                            />
                            {(fromDate || toDate) && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFromDate("");
                                        setToDate("");
                                    }}
                                    className="text-xs font-medium text-[#64665f] underline hover:text-[#20221f]"
                                >
                                    Clear filter
                                </button>
                            )}
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-xs text-[#64665f]">
                                {displayedAvailability.length} slot{displayedAvailability.length === 1 ? "" : "s"}
                            </span>
                            <button
                                type="button"
                                onClick={() => void loadAvailability()}
                                disabled={loading}
                                aria-label="Refresh availability list"
                                title="Refresh list"
                                className="flex h-8 w-8 items-center justify-center rounded-md border border-[#d8d8d1] bg-white text-[#555750] hover:bg-[#f0f0ec] disabled:opacity-50"
                            >
                                <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                            </button>
                        </div>
                    </div>

                    {/* Slots Table */}
                    <div className="max-h-60 overflow-y-auto rounded-lg border border-[#e0e0da]">
                        <table className="w-full min-w-[500px] border-collapse text-left">
                            <thead className="sticky top-0 z-10 bg-[#f8f8f5] text-xs font-semibold uppercase tracking-wider text-[#64665f]">
                                <tr>
                                    <th className="px-4 py-2.5">Date</th>
                                    <th className="px-4 py-2.5">Time Range</th>
                                    <th className="px-4 py-2.5">Status</th>
                                    <th className="px-4 py-2.5">Price</th>
                                    <th className="px-4 py-2.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#eeeeea]">
                                {loading ? (
                                    <tr>
                                        <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#64665f]">
                                            Loading availability slots…
                                        </td>
                                    </tr>
                                ) : displayedAvailability.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#64665f]">
                                            No availability slots defined for this space. Add a single slot or use Bulk
                                            generate below.
                                        </td>
                                    </tr>
                                ) : (
                                    displayedAvailability.map((item) => (
                                        <tr
                                            key={item.availabilityId}
                                            className={`transition-colors hover:bg-[#fcfcfa] ${
                                                editingAvailabilityId === item.availabilityId ? "bg-[#f1f7f2]" : ""
                                            }`}
                                        >
                                            <td className="px-4 py-2.5 text-sm font-medium text-[#20221f]">
                                                {formatDisplayDate(item.availableDate)}
                                            </td>
                                            <td className="whitespace-nowrap px-4 py-2.5 text-sm text-[#454741]">
                                                <span className="inline-flex items-center gap-1 font-mono text-xs">
                                                    <Clock size={12} className="text-[#64665f]" />
                                                    {displayTime(item.startTime)} - {displayTime(item.endTime)}
                                                </span>
                                            </td>
                                            <td className="px-4 py-2.5 text-sm">
                                                <span
                                                    className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${statusTone(
                                                        item.status,
                                                    )}`}
                                                >
                                                    {item.status}
                                                </span>
                                            </td>
                                            <td className="whitespace-nowrap px-4 py-2.5 text-sm font-medium text-[#343630]">
                                                {item.price == null
                                                    ? "—"
                                                    : `${item.price.toLocaleString("vi-VN")} VND`}
                                            </td>
                                            <td className="px-4 py-2.5 text-right">
                                                <div className="flex justify-end gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => editAvailability(item)}
                                                        aria-label="Edit slot"
                                                        title="Edit slot"
                                                        className="flex h-7 w-7 items-center justify-center rounded-md text-[#555750] hover:bg-[#f0f0ec]"
                                                    >
                                                        <Pencil size={14} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setDeleteError("");
                                                            setPendingDelete(item);
                                                        }}
                                                        aria-label="Delete slot"
                                                        title="Delete slot"
                                                        className="flex h-7 w-7 items-center justify-center rounded-md text-[#a34d42] hover:bg-[#fbefed]"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="mt-5 rounded-lg border border-[#e0e0da] bg-[#fafaf8] p-4">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#e8e8e2] pb-3">
                            <div className="inline-flex rounded-md border border-[#d8d8d1] bg-white p-0.5">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFormMode("single");
                                        setError("");
                                    }}
                                    className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                                        formMode === "single"
                                            ? "bg-[#39724b] text-white"
                                            : "text-[#555750] hover:bg-[#f0f0ec]"
                                    }`}
                                >
                                    {editingAvailabilityId ? "Edit single slot" : "Single slot"}
                                </button>
                                <button
                                    type="button"
                                    disabled={Boolean(editingAvailabilityId)}
                                    onClick={() => {
                                        setFormMode("bulk");
                                        setError("");
                                    }}
                                    className={`flex items-center gap-1 rounded px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                                        formMode === "bulk"
                                            ? "bg-[#39724b] text-white"
                                            : "text-[#555750] hover:bg-[#f0f0ec]"
                                    }`}
                                >
                                    <Layers size={13} />
                                    Bulk generate
                                </button>
                            </div>

                            <p className="text-xs text-[#686a64]">
                                Operating hours:{" "}
                                <span className="font-medium text-[#343630]">
                                    {formattedOperatingHours || "Not specified"}
                                </span>{" "}
                                · Rate:{" "}
                                <span className="font-medium text-[#343630]">{formattedHourlyRate}</span>
                            </p>
                        </div>

                        {formMode === "single" ? (
                            <form onSubmit={handleSaveAvailability} className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-6">
                                <label className="min-w-0 grid gap-1.5 text-xs font-medium text-[#555750] lg:col-span-2">
                                    Date
                                    <input
                                        type="date"
                                        required
                                        value={form.availableDate}
                                        onChange={(event) =>
                                            setForm((current) => ({ ...current, availableDate: event.target.value }))
                                        }
                                        className={fieldClassName}
                                    />
                                </label>
                                <label className="min-w-0 grid gap-1.5 text-xs font-medium text-[#555750] lg:col-span-2">
                                    Start
                                    <input
                                        type="time"
                                        required
                                        value={form.startTime}
                                        onChange={(event) => updateTimeRange("startTime", event.target.value)}
                                        className={fieldClassName}
                                    />
                                </label>
                                <label className="min-w-0 grid gap-1.5 text-xs font-medium text-[#555750] lg:col-span-2">
                                    End
                                    <input
                                        type="time"
                                        required
                                        value={form.endTime}
                                        onChange={(event) => updateTimeRange("endTime", event.target.value)}
                                        className={fieldClassName}
                                    />
                                </label>
                                <label className="min-w-0 grid gap-1.5 text-xs font-medium text-[#555750] lg:col-span-3">
                                    Status
                                    <select
                                        value={form.status}
                                        onChange={(event) =>
                                            setForm((current) => ({
                                                ...current,
                                                status: event.target.value as ProviderSpaceAvailabilityRequest["status"],
                                            }))
                                        }
                                        className={fieldClassName}
                                    >
                                        <option value="AVAILABLE">Available</option>
                                        <option value="BLOCKED">Blocked</option>
                                        <option value="CLOSED">Closed</option>
                                    </select>
                                </label>
                                <label className="min-w-0 grid gap-1.5 text-xs font-medium text-[#555750] lg:col-span-3">
                                    Price (VND)
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        pattern="[0-9]*"
                                        placeholder="e.g. 500000"
                                        value={form.price ?? ""}
                                        onChange={(event) => {
                                            const digitsOnly = event.target.value.replace(/\D/g, "");
                                            setForm((current) => ({
                                                ...current,
                                                price: digitsOnly === "" ? null : Number(digitsOnly),
                                            }));
                                        }}
                                        onBlur={() =>
                                            setForm((current) => ({
                                                ...current,
                                                price:
                                                    current.price == null
                                                        ? null
                                                        : ceilToThousand(current.price),
                                            }))
                                        }
                                        className={fieldClassName}
                                    />
                                </label>
                                <div className="flex items-end justify-end gap-2 sm:col-span-2 lg:col-span-6">
                                    <Button
                                        type="submit"
                                        size="sm"
                                        variant="primary"
                                        disabled={saving}
                                    >
                                        {saving
                                            ? "Saving…"
                                            : editingAvailabilityId
                                              ? "Update slot"
                                              : "Add availability"}
                                    </Button>
                                    {editingAvailabilityId && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="secondary"
                                            onClick={resetAvailabilityForm}
                                        >
                                            Cancel edit
                                        </Button>
                                    )}
                                </div>
                            </form>
                        ) : (
                            <form
                                onSubmit={handleBulkGenerateAvailability}
                                className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-6"
                            >
                                <label className="min-w-0 grid gap-1.5 text-xs font-medium text-[#555750] lg:col-span-3">
                                    Start date
                                    <input
                                        type="date"
                                        required
                                        value={bulkConfig.startDate}
                                        onChange={(event) =>
                                            setBulkConfig((current) => ({
                                                ...current,
                                                startDate: event.target.value,
                                                endDate:
                                                    !current.endDate || current.endDate < event.target.value
                                                        ? event.target.value
                                                        : current.endDate,
                                            }))
                                        }
                                        className={fieldClassName}
                                    />
                                </label>
                                <label className="min-w-0 grid gap-1.5 text-xs font-medium text-[#555750] lg:col-span-3">
                                    End date
                                    <input
                                        type="date"
                                        required
                                        min={bulkConfig.startDate || undefined}
                                        value={bulkConfig.endDate}
                                        onChange={(event) =>
                                            setBulkConfig((current) => ({ ...current, endDate: event.target.value }))
                                        }
                                        className={fieldClassName}
                                    />
                                </label>

                                {hasDaySchedule && (
                                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#2f603e] sm:col-span-2 lg:col-span-6">
                                        <input
                                            type="checkbox"
                                            checked={bulkConfig.usePerDayOperatingHours}
                                            onChange={(event) =>
                                                setBulkConfig((current) => ({
                                                    ...current,
                                                    usePerDayOperatingHours: event.target.checked,
                                                }))
                                            }
                                            className="h-4 w-4 rounded border-[#d8d8d1] accent-[#39724b]"
                                        />
                                        Use space operating hours per day ({formattedOperatingHours})
                                    </label>
                                )}

                                {!(bulkConfig.usePerDayOperatingHours && hasDaySchedule) && (
                                    <>
                                        <label className="min-w-0 grid gap-1.5 text-xs font-medium text-[#555750] lg:col-span-3">
                                            Daily open time
                                            <input
                                                type="time"
                                                required
                                                value={bulkConfig.startTime}
                                                onChange={(event) =>
                                                    setBulkConfig((current) => ({ ...current, startTime: event.target.value }))
                                                }
                                                className={fieldClassName}
                                            />
                                        </label>
                                        <label className="min-w-0 grid gap-1.5 text-xs font-medium text-[#555750] lg:col-span-3">
                                            Daily close time
                                            <input
                                                type="time"
                                                required
                                                value={bulkConfig.endTime}
                                                onChange={(event) =>
                                                    setBulkConfig((current) => ({ ...current, endTime: event.target.value }))
                                                }
                                                className={fieldClassName}
                                            />
                                        </label>
                                    </>
                                )}

                                <label className="min-w-0 grid gap-1.5 text-xs font-medium text-[#555750] lg:col-span-2">
                                    Slot sizing mode
                                    <select
                                        value={bulkConfig.slotSizingMode}
                                        onChange={(event) =>
                                            setBulkConfig((current) => ({
                                                ...current,
                                                slotSizingMode: event.target.value as "slotsPerDay" | "fixedDuration",
                                            }))
                                        }
                                        className={fieldClassName}
                                    >
                                        <option value="fixedDuration">Fixed duration (min)</option>
                                        <option value="slotsPerDay">Slots per day</option>
                                    </select>
                                </label>

                                {bulkConfig.slotSizingMode === "fixedDuration" ? (
                                    <label className="min-w-0 grid gap-1.5 text-xs font-medium text-[#555750] lg:col-span-2">
                                        <span>
                                            Slot duration (min)
                                            {minBookingHours != null && (
                                                <span className="ml-1 font-normal text-[#686a64]">
                                                    (min {minSlotDurationMinutes})
                                                </span>
                                            )}
                                        </span>
                                        <input
                                            type="number"
                                            min={minSlotDurationMinutes}
                                            step="15"
                                            required
                                            value={bulkConfig.slotDurationMinutes || ""}
                                            onChange={(event) => {
                                                const raw = event.target.value;
                                                setBulkConfig((current) => ({
                                                    ...current,
                                                    slotDurationMinutes: raw === "" ? 0 : Number(raw),
                                                }));
                                            }}
                                            onBlur={() =>
                                                setBulkConfig((current) => ({
                                                    ...current,
                                                    slotDurationMinutes: Math.max(
                                                        minSlotDurationMinutes,
                                                        current.slotDurationMinutes || minSlotDurationMinutes,
                                                    ),
                                                }))
                                            }
                                            className={fieldClassName}
                                        />
                                    </label>
                                ) : (
                                    <label className="min-w-0 grid gap-1.5 text-xs font-medium text-[#555750] lg:col-span-2">
                                        Slots per day
                                        <input
                                            type="number"
                                            min="1"
                                            max="24"
                                            required
                                            value={bulkConfig.slotsPerDay}
                                            onChange={(event) =>
                                                setBulkConfig((current) => ({
                                                    ...current,
                                                    slotsPerDay: Math.max(1, Number(event.target.value) || 1),
                                                }))
                                            }
                                            className={fieldClassName}
                                        />
                                    </label>
                                )}

                                <label className="min-w-0 grid gap-1.5 text-xs font-medium text-[#555750] lg:col-span-2">
                                    Break between slots (min)
                                    <input
                                        type="number"
                                        min="0"
                                        step="5"
                                        required
                                        value={bulkConfig.breakMinutes}
                                        onChange={(event) =>
                                            setBulkConfig((current) => ({
                                                ...current,
                                                breakMinutes: Math.max(0, Number(event.target.value) || 0),
                                            }))
                                        }
                                        className={fieldClassName}
                                    />
                                </label>

                                {bulkConfig.slotSizingMode === "slotsPerDay" && (
                                    <label className="min-w-0 grid gap-1.5 text-xs font-medium text-[#555750] lg:col-span-3">
                                        Round slot duration
                                        <select
                                            value={bulkConfig.roundToMinutes}
                                            onChange={(event) =>
                                                setBulkConfig((current) => ({
                                                    ...current,
                                                    roundToMinutes: Number(event.target.value),
                                                }))
                                            }
                                            className={fieldClassName}
                                        >
                                            <option value={0}>Exact minutes</option>
                                            <option value={15}>Multiple of 15 min</option>
                                            <option value={30}>Multiple of 30 min</option>
                                            <option value={60}>Full hours (60 min)</option>
                                        </select>
                                    </label>
                                )}

                                <label
                                    className={`min-w-0 grid gap-1.5 text-xs font-medium text-[#555750] ${
                                        bulkConfig.slotSizingMode === "slotsPerDay" ? "lg:col-span-3" : "lg:col-span-6"
                                    }`}
                                >
                                    Default status
                                    <select
                                        value={bulkConfig.status}
                                        onChange={(event) =>
                                            setBulkConfig((current) => ({
                                                ...current,
                                                status: event.target.value as ProviderSpaceAvailabilityRequest["status"],
                                            }))
                                        }
                                        className={fieldClassName}
                                    >
                                        <option value="AVAILABLE">Available</option>
                                        <option value="BLOCKED">Blocked</option>
                                        <option value="CLOSED">Closed</option>
                                    </select>
                                </label>

                                <div className="flex flex-wrap gap-4 text-xs text-[#454741] sm:col-span-2 lg:col-span-6">
                                    {hasDaySchedule && !bulkConfig.usePerDayOperatingHours && (
                                        <label className="inline-flex items-center gap-2">
                                            <input
                                                type="checkbox"
                                                checked={bulkConfig.skipNonOperatingDays}
                                                onChange={(event) =>
                                                    setBulkConfig((current) => ({
                                                        ...current,
                                                        skipNonOperatingDays: event.target.checked,
                                                    }))
                                                }
                                                className="h-4 w-4 rounded border-[#d8d8d1] accent-[#39724b]"
                                            />
                                            Skip non-operating days
                                        </label>
                                    )}
                                    <label className="inline-flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            checked={bulkConfig.skipExistingSlots}
                                            onChange={(event) =>
                                                setBulkConfig((current) => ({
                                                    ...current,
                                                    skipExistingSlots: event.target.checked,
                                                }))
                                            }
                                            className="h-4 w-4 rounded border-[#d8d8d1] accent-[#39724b]"
                                        />
                                        Skip slots that already exist
                                    </label>
                                </div>

                                <div className="rounded-md border border-[#e0e0da] bg-white p-3 text-xs text-[#454741] sm:col-span-2 lg:col-span-6">
                                    {bulkPreview.error ? (
                                        <p className="text-[#9c4339]">{bulkPreview.error}</p>
                                    ) : (
                                        <div className="space-y-2">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <span className="font-semibold text-[#20221f]">
                                                    Preview: {bulkPreview.slots.length} new slot
                                                    {bulkPreview.slots.length === 1 ? "" : "s"} across{" "}
                                                    {bulkPreview.matchedDaysCount} day
                                                    {bulkPreview.matchedDaysCount === 1 ? "" : "s"}
                                                </span>
                                                <span className="text-[#686a64]">
                                                    Rate: {formattedHourlyRate}
                                                </span>
                                            </div>
                                            <div className="space-y-1.5 pt-1">
                                                {bulkPreview.dayGroupPreviews.map((group, idx) => (
                                                    <div key={idx} className="flex flex-wrap items-center gap-1.5">
                                                        <span className="font-semibold text-[#343630]">
                                                            {group.daysLabel} ({group.windowLabel}):
                                                        </span>
                                                        {group.slots.map((slot, sIdx) => (
                                                            <span
                                                                key={sIdx}
                                                                className="rounded bg-[#f0f0ec] px-2 py-0.5 font-mono text-[11px] text-[#343630]"
                                                            >
                                                                {slot.startTime} - {slot.endTime}
                                                            </span>
                                                        ))}
                                                    </div>
                                                ))}
                                            </div>
                                            {bulkPreview.skippedDuplicatesCount > 0 && (
                                                <p className="text-[#64665f]">
                                                    ({bulkPreview.skippedDuplicatesCount} duplicate slot
                                                    {bulkPreview.skippedDuplicatesCount === 1 ? "" : "s"} skipped)
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </div>

                                <div className="flex items-center justify-end gap-2 sm:col-span-2 lg:col-span-6">
                                    <Button
                                        type="submit"
                                        size="sm"
                                        variant="primary"
                                        disabled={
                                            saving ||
                                            Boolean(bulkPreview.error) ||
                                            bulkPreview.slots.length === 0
                                        }
                                    >
                                        {saving && bulkProgress
                                            ? `Generating ${bulkProgress.current}/${bulkProgress.total}…`
                                            : `Generate ${bulkPreview.slots.length} slot${bulkPreview.slots.length === 1 ? "" : "s"}`}
                                    </Button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>

                <div className="flex shrink-0 justify-end border-t border-[#eeeeea] px-5 py-4 sm:px-6">
                    <button
                        type="button"
                        onClick={onClose}
                        className="h-9 rounded-md bg-[#20221f] px-4 text-sm font-semibold text-white hover:bg-[#393b36]"
                    >
                        Close
                    </button>
                </div>
            </section>

            {pendingDelete && (
                <ConfirmDeleteDialog
                    title="Delete this availability slot?"
                    description={`The availability on ${pendingDelete.availableDate} (${displayTime(pendingDelete.startTime)}–${displayTime(pendingDelete.endTime)}) will be permanently deleted.`}
                    error={deleteError || undefined}
                    confirming={deleting}
                    onCancel={() => {
                        if (!deleting) setPendingDelete(null);
                    }}
                    onConfirm={() => void confirmDeleteAvailability()}
                />
            )}
        </div>
    );
}
