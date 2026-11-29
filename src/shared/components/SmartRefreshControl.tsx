"use client";

import { Check, RefreshCw } from "lucide-react";
import type { RevalidationFeedback } from "@/shared/hooks/useSmartApiRevalidation";

type Props = {
  locale: "en" | "vi";
  checking: boolean;
  hasNewData: boolean;
  feedback: RevalidationFeedback;
  onRefresh: () => void;
};

export function SmartRefreshControl({
  locale,
  checking,
  hasNewData,
  feedback,
  onRefresh,
}: Props) {
  const isVi = locale === "vi";

  if (hasNewData) {
    return (
      <button
        type="button"
        onClick={onRefresh}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
        title={isVi ? "Phát hiện dữ liệu mới — bấm để cập nhật" : "New data available — click to refresh"}
      >
        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
        <RefreshCw size={13} aria-hidden="true" />
        <span className="hidden sm:inline">{isVi ? "Có dữ liệu mới" : "New data"}</span>
      </button>
    );
  }

  const label =
    feedback === "updated"
      ? isVi
        ? "Đã cập nhật"
        : "Updated"
      : feedback === "up_to_date"
        ? isVi
          ? "Đã mới nhất"
          : "Up to date"
        : isVi
          ? "Kiểm tra dữ liệu mới"
          : "Check for new data";

  return (
    <button
      type="button"
      onClick={onRefresh}
      disabled={checking}
      aria-label={label}
      title={label}
      className={`flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 disabled:opacity-60 ${
        feedback !== "idle"
          ? "border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700"
          : "w-9 text-slate-600 hover:bg-slate-100"
      }`}
    >
      {feedback !== "idle" ? (
        <>
          <Check size={14} className="text-emerald-600" aria-hidden="true" />
          <span className="hidden sm:inline">{label}</span>
        </>
      ) : (
        <RefreshCw size={16} className={checking ? "animate-spin" : ""} aria-hidden="true" />
      )}
    </button>
  );
}
