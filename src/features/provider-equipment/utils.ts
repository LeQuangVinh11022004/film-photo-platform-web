import axios from "axios";

export const PAGE_SIZE = 5;

export const FIELD_CLASS_NAME =
  "h-10 w-full rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

export const EQUIPMENT_CATEGORIES = [
  "Camera",
  "Lens",
  "Lighting",
  "Darkroom",
  "Enlarger",
  "Film Processor",
  "Audio",
  "Support",
  "Other",
] as const;

export function getResourceErrorMessage(error: unknown): string {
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

export function getStatusTone(status: string): string {
  return status.toUpperCase() === "ACTIVE"
    ? "bg-[#e5f0e8] text-[#39724b]"
    : "bg-[#f5e4e1] text-[#a34d42]";
}

export function getConditionTone(condition: string): string {
  const normalized = condition.toUpperCase();
  if (normalized === "GOOD") return "bg-[#e5f0e8] text-[#39724b]";
  if (normalized === "NEEDS_REPAIR" || normalized === "UNDER_MAINTENANCE") {
    return "bg-[#f8edd9] text-[#93651e]";
  }
  return "bg-[#f5e4e1] text-[#a34d42]";
}

export function formatVndPrice(value: number | null): string {
  if (value == null) return "—";
  return `${value.toLocaleString("vi-VN")} VND`;
}
