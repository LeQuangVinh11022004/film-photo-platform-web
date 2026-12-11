import axios from "axios";
import type { ProviderSpace, ProviderSpaceImage } from "@/features/provider-space";

export function getProviderSpaceErrorMessage(error: unknown) {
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

export function getSpaceStatusTone(status: string) {
  return status.toUpperCase() === "ACTIVE"
    ? "bg-[#e5f0e8] text-[#39724b]"
    : "bg-[#f5e4e1] text-[#a34d42]";
}

export function getSpaceConditionTone(condition: string | undefined | null) {
  const normalized = (condition ?? "GOOD").toUpperCase();
  if (normalized === "GOOD") return "bg-[#e5f0e8] text-[#39724b]";
  if (normalized === "NEEDS_REPAIR" || normalized === "UNDER_MAINTENANCE") {
    return "bg-[#f8edd9] text-[#93651e]";
  }
  return "bg-[#f5e4e1] text-[#a34d42]";
}

export function formatSpaceHourlyRate(hourlyRate: number | null | undefined, fallback = "—") {
  if (hourlyRate == null) return fallback;
  return `${hourlyRate.toLocaleString("vi-VN")} VND/h`;
}

export function getSpaceCoverImage(images: ProviderSpaceImage[]): ProviderSpaceImage | null {
  if (!images || images.length === 0) return null;
  const realImages = images.filter(
    (image) => image.imageUrl && !image.imageUrl.includes("example.com"),
  );
  const pool = realImages.length > 0 ? realImages : images;
  return (
    pool.find((image) => image.imageType?.toUpperCase() === "COVER") ??
    pool[pool.length - 1] ??
    pool[0] ??
    null
  );
}

export function exportSpacesCsv(rows: ProviderSpace[], filename: string) {
  const header = [
    "Space ID",
    "Name",
    "Type",
    "Description",
    "Address",
    "Capacity",
    "Hourly Rate (VND/h)",
    "Status",
  ];
  const csv = [
    header,
    ...rows.map((space) => [
      space.spaceId,
      space.name,
      space.type,
      space.description,
      space.address,
      space.capacity ?? "",
      space.hourlyRate ?? "",
      space.status,
    ]),
  ]
    .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","))
    .join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
