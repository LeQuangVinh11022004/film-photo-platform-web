"use client";

import { useEffect, useState, type FormEvent } from "react";
import axios from "axios";
import { Loader2, Send, Star, X } from "lucide-react";
import { replyProviderReview } from "@/features/provider-review/api";
import type { ProviderReview } from "@/features/provider-review/types";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { formatVietnamDateTime } from "@/shared/utils/scheduleTimezone";

type ProviderReviewReplyModalProps = {
  review: ProviderReview | null;
  onClose: () => void;
  onReplied: (updated: ProviderReview) => void;
};

const MAX_REPLY_LENGTH = 2000;

function errorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { detail?: string; message?: string; title?: string } | undefined;
    return data?.message ?? data?.detail ?? data?.title ?? fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

function ProviderReviewReplyModalContent({
  review,
  onClose,
  onReplied,
}: {
  review: ProviderReview;
  onClose: () => void;
  onReplied: (updated: ProviderReview) => void;
}) {
  const { locale, messages } = useProviderLanguage();
  const t = messages.ratingFeedback;
  const hasExistingReply = Boolean(review.providerReply?.trim());

  const [reply, setReply] = useState(review.providerReply ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !saving) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, saving]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = reply.trim();
    if (!trimmed || saving) return;

    setError("");
    setSaving(true);
    try {
      const updated = await replyProviderReview(review.reviewId, { reply: trimmed });
      onReplied(updated);
      onClose();
    } catch (err) {
      setError(errorMessage(err, t.replyError));
    } finally {
      setSaving(false);
    }
  }

  const remaining = Math.max(0, MAX_REPLY_LENGTH - reply.length);
  const clampedRating = Math.min(5, Math.max(0, Math.round(review.rating)));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/45 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="provider-review-reply-title"
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[#e0e0da] bg-white shadow-xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-4 border-b border-[#eeeeea] px-5 py-4">
          <h2 id="provider-review-reply-title" className="text-base font-semibold text-[#292b27]">
            {hasExistingReply ? t.editReplyModalTitle : t.replyModalTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={t.closeModal}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#777973] transition-colors hover:bg-[#f0f0ec] disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </header>

        <form onSubmit={(event) => void handleSubmit(event)} className="flex min-h-0 flex-1 flex-col">
          <div className="space-y-4 overflow-y-auto px-5 py-4">
            <div className="rounded-lg border border-[#e6e7e0] bg-[#fafaf8] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[#292b27]">
                    {review.customerName?.trim() || t.customerFallback}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#777973]">
                    <span>{review.spaceName?.trim() || t.spaceFallback}</span>
                    {review.spaceType && (
                      <span className="rounded-full bg-[#edf2ee] px-2 py-0.5 text-[11px] font-medium text-[#315f40]">
                        {review.spaceType}
                      </span>
                    )}
                    <span>·</span>
                    <time dateTime={review.createdAt}>
                      {formatVietnamDateTime(review.createdAt, locale === "vi" ? "vi-VN" : "en-US", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </time>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <Star
                      key={idx}
                      size={13}
                      className={idx < clampedRating ? "fill-amber-400 text-amber-400" : "text-[#d8d8d1]"}
                    />
                  ))}
                  <span className="ml-1 tabular-nums">{review.rating.toFixed(1)}</span>
                </div>
              </div>

              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#454741]">
                {review.comment?.trim() || <span className="italic text-[#858680]">{t.noComment}</span>}
              </p>

              <p className="mt-2.5 text-[11px] text-[#858680]">
                {t.bookingLabel}: <span className="font-mono">{review.bookingId}</span>
              </p>
            </div>

            {error && (
              <p role="alert" className="rounded-md bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </p>
            )}

            <label className="block text-sm font-medium text-[#555750]">
              <span className="flex items-center justify-between gap-2">
                <span>{t.replyLabel}</span>
                <span
                  className={`text-xs font-normal tabular-nums ${
                    remaining === 0
                      ? "text-red-600"
                      : remaining <= 100
                        ? "text-amber-600"
                        : "text-[#858680]"
                  }`}
                >
                  {remaining} {t.remainingChars}
                </span>
              </span>
              <textarea
                value={reply}
                onChange={(event) => setReply(event.target.value)}
                maxLength={MAX_REPLY_LENGTH}
                placeholder={t.replyPlaceholder}
                rows={4}
                className="mt-1.5 w-full resize-y rounded-md border border-[#d8d8d1] bg-white px-3 py-2.5 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15"
                required
                autoFocus
              />
            </label>

            {review.providerRepliedAt && (
              <p className="text-xs text-[#858680]">
                {t.repliedAt}:{" "}
                <time dateTime={review.providerRepliedAt}>
                  {formatVietnamDateTime(review.providerRepliedAt, locale === "vi" ? "vi-VN" : "en-US", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </time>
              </p>
            )}
          </div>

          <footer className="flex items-center justify-end gap-2 border-t border-[#eeeeea] bg-[#fbfbf9] px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-md border border-[#d8d8d1] bg-white px-4 py-2 text-sm font-semibold text-[#454741] transition-colors hover:bg-[#f5f5f1] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving || !reply.trim()}
              className="inline-flex items-center gap-2 rounded-md bg-[#39724b] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#2f603e] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              {saving ? t.savingReply : hasExistingReply ? t.saveReply : t.sendReply}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

export function ProviderReviewReplyModal({
  review,
  onClose,
  onReplied,
}: ProviderReviewReplyModalProps) {
  if (!review) return null;

  return (
    <ProviderReviewReplyModalContent
      key={review.reviewId}
      review={review}
      onClose={onClose}
      onReplied={onReplied}
    />
  );
}
