"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { CheckCircle2, Clock, MessageSquareReply, RotateCcw, Search, Star } from "lucide-react";
import { listProviderReviews } from "@/features/provider-review/api";
import { ProviderReviewReplyModal } from "@/features/provider-review/components/ProviderReviewReplyModal";
import type { ProviderReview } from "@/features/provider-review/types";
import { listMyProviderSpaces } from "@/features/provider-space/api";
import type { ProviderSpace } from "@/features/provider-space";
import { PageHeader } from "@/shared/components/PageHeader";
import { Pagination } from "@/shared/components/Pagination";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import { formatVietnamDateTime } from "@/shared/utils/scheduleTimezone";

const PAGE_SIZE = 20;

const fieldClassName =
  "h-10 rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

function errorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { detail?: string; message?: string; title?: string } | undefined;
    return data?.message ?? data?.detail ?? data?.title ?? fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

function renderStars(rating: number) {
  const filled = Math.min(5, Math.max(0, Math.round(rating)));
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`${rating} / 5`}>
      {Array.from({ length: 5 }).map((_, index) => (
        <Star
          key={index}
          size={14}
          className={index < filled ? "fill-amber-400 text-amber-400" : "text-[#d8d8d1]"}
        />
      ))}
    </div>
  );
}

export default function ProviderReviewPage() {
  const revalidationVersion = useApiRevalidationVersion();
  const lastRevalidationVersion = useRef(revalidationVersion);
  const { locale, messages } = useProviderLanguage();
  const t = messages.ratingFeedback;

  const [spaces, setSpaces] = useState<ProviderSpace[]>([]);
  const [spaceId, setSpaceId] = useState("");
  const [ratingFilter, setRatingFilter] = useState("");
  const [replyStatusFilter, setReplyStatusFilter] = useState<"" | "replied" | "pending">("");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);

  const selectedSpaceType = useMemo(() => {
    if (!spaceId) return undefined;
    return spaces.find((space) => space.spaceId === spaceId)?.type?.trim() || undefined;
  }, [spaceId, spaces]);

  const [items, setItems] = useState<ProviderReview[]>([]);
  const [averageRating, setAverageRating] = useState(0);
  const [totalReviews, setTotalReviews] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [activeReplyReview, setActiveReplyReview] = useState<ProviderReview | null>(null);

  useEffect(() => {
    let cancelled = false;
    listMyProviderSpaces({ page: 1, pageSize: 100 })
      .then((result) => {
        if (!cancelled) setSpaces(result.items ?? []);
      })
      .catch(() => {
        // Space list is optional for filtering; reviews still load without it
      });
    return () => {
      cancelled = true;
    };
  }, [revalidationVersion]);

  useEffect(() => {
    let cancelled = false;
    const isBackgroundRefresh = lastRevalidationVersion.current !== revalidationVersion;
    lastRevalidationVersion.current = revalidationVersion;
    const load = async () => {
      if (!isBackgroundRefresh) setLoading(true);
      setLoadError("");
      try {
        const result = await listProviderReviews({
          spaceType: selectedSpaceType,
          spaceId: spaceId || undefined,
          page,
          pageSize: PAGE_SIZE,
        });
        if (cancelled) return;
        setItems(result.items ?? []);
        setAverageRating(result.averageRating ?? 0);
        setTotalReviews(result.totalReviews ?? 0);
      } catch (error) {
        if (!cancelled) {
          setLoadError(errorMessage(error, t.loadError));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [page, selectedSpaceType, spaceId, t.loadError, revalidationVersion]);

  const visibleItems = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (ratingFilter && Math.round(item.rating) !== Number(ratingFilter)) {
        return false;
      }
      const hasReply = Boolean(item.providerReply?.trim());
      if (replyStatusFilter === "replied" && !hasReply) return false;
      if (replyStatusFilter === "pending" && hasReply) return false;
      if (!normalizedQuery) return true;

      const haystack = [
        item.customerName,
        item.spaceName,
        item.spaceType,
        item.bookingId,
        item.comment,
        item.providerReply,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [items, ratingFilter, replyStatusFilter, searchQuery]);

  const repliedOnPage = useMemo(
    () => items.filter((item) => Boolean(item.providerReply?.trim())).length,
    [items],
  );
  const pendingOnPage = items.length - repliedOnPage;

  const hasActiveFilters = Boolean(
    spaceId || ratingFilter || replyStatusFilter || searchQuery.trim(),
  );

  function handleSpaceChange(nextSpaceId: string) {
    setSpaceId(nextSpaceId);
    setPage(1);
  }

  function resetFilters() {
    setSpaceId("");
    setRatingFilter("");
    setReplyStatusFilter("");
    setSearchQuery("");
    setPage(1);
  }

  function handleReplied(updated: ProviderReview) {
    setItems((current) =>
      current.map((item) => (item.reviewId === updated.reviewId ? updated : item)),
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        eyebrow={messages.common.providerWorkspace}
        title={t.title}
        description={t.description}
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#e2e4dd] bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-[#777973]">{t.averageRating}</p>
          <div className="mt-2 flex items-center gap-2.5">
            <span className="text-2xl font-bold tabular-nums text-[#292b27]">
              {averageRating.toFixed(1)}
            </span>
            {renderStars(averageRating)}
          </div>
        </div>

        <div className="rounded-xl border border-[#e2e4dd] bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-[#777973]">{t.totalReviews}</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#292b27]">{totalReviews}</p>
        </div>

        <div className="rounded-xl border border-[#e2e4dd] bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-[#777973]">{t.repliedCount}</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#39724b]">{repliedOnPage}</p>
        </div>

        <div className="rounded-xl border border-[#e2e4dd] bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-[#777973]">{t.pendingCount}</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#93651e]">{pendingOnPage}</p>
        </div>
      </section>

      <section className="rounded-xl border border-[#e2e4dd] bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b border-[#eeeeea] p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#858680]"
            />
            <input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className={`${fieldClassName} w-full pl-9`}
            />
          </div>

          <select
            value={spaceId}
            onChange={(event) => handleSpaceChange(event.target.value)}
            aria-label={t.allSpaces}
            className={`${fieldClassName} max-w-[240px]`}
          >
            <option value="">{t.allSpaces}</option>
            {spaces.map((space) => (
              <option key={space.spaceId} value={space.spaceId}>
                {space.type ? `${space.name} (${space.type})` : space.name}
              </option>
            ))}
          </select>

          <select
            value={ratingFilter}
            onChange={(event) => setRatingFilter(event.target.value)}
            aria-label={t.allRatings}
            className={fieldClassName}
          >
            <option value="">{t.allRatings}</option>
            {[5, 4, 3, 2, 1].map((stars) => (
              <option key={stars} value={String(stars)}>
                {stars} {t.starsLabel}
              </option>
            ))}
          </select>

          <select
            value={replyStatusFilter}
            onChange={(event) =>
              setReplyStatusFilter(event.target.value as "" | "replied" | "pending")
            }
            aria-label={t.allReplyStatuses}
            className={fieldClassName}
          >
            <option value="">{t.allReplyStatuses}</option>
            <option value="replied">{t.repliedStatus}</option>
            <option value="pending">{t.pendingStatus}</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#d8d8d1] bg-white px-3 text-sm font-medium text-[#555750] transition-colors hover:bg-[#f5f5f1]"
            >
              <RotateCcw size={14} />
              {t.resetFilters}
            </button>
          )}
        </div>

        {loadError && (
          <div className="p-4">
            <p role="alert" className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">
              {loadError}
            </p>
          </div>
        )}

        {loading ? (
          <div className="px-5 py-14 text-center text-sm text-[#777973]">{messages.common.loading}</div>
        ) : loadError ? null : visibleItems.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <Star className="mx-auto mb-3 text-[#b5b7ae]" size={28} />
            <p className="text-sm font-semibold text-[#343630]">{t.emptyTitle}</p>
            <p className="mt-1 text-sm text-[#777973]">
              {hasActiveFilters ? t.emptyFilteredDescription : t.emptyDescription}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#eeeeea] bg-[#fafaf8] text-xs font-semibold uppercase tracking-wide text-[#686a64]">
                  <th className="px-4 py-3">{t.columns.customer}</th>
                  <th className="px-4 py-3">{t.columns.space}</th>
                  <th className="px-4 py-3">{t.columns.rating}</th>
                  <th className="px-4 py-3">{t.columns.review}</th>
                  <th className="px-4 py-3">{t.columns.reply}</th>
                  <th className="px-4 py-3">{t.columns.date}</th>
                  <th className="px-4 py-3 text-right">{t.columns.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eeeeea]">
                {visibleItems.map((review) => {
                  const hasReply = Boolean(review.providerReply?.trim());
                  return (
                    <tr key={review.reviewId} className="align-top transition-colors hover:bg-[#fbfbf9]">
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#292b27]">
                          {review.customerName?.trim() || t.customerFallback}
                        </p>
                        <p
                          className="mt-0.5 font-mono text-[11px] text-[#858680]"
                          title={review.bookingId}
                        >
                          #{review.bookingId.slice(0, 8)}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-medium text-[#343630]">
                          {review.spaceName?.trim() || t.spaceFallback}
                        </p>
                        {review.spaceType && (
                          <span className="mt-1 inline-block rounded-full bg-[#edf2ee] px-2 py-0.5 text-[11px] font-medium text-[#315f40]">
                            {review.spaceType}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {renderStars(review.rating)}
                          <span className="text-xs font-semibold tabular-nums text-[#343630]">
                            {review.rating.toFixed(1)}
                          </span>
                        </div>
                      </td>

                      <td className="max-w-[280px] px-4 py-3.5">
                        {review.comment?.trim() ? (
                          <p className="line-clamp-3 whitespace-pre-wrap text-sm leading-5 text-[#454741]">
                            {review.comment}
                          </p>
                        ) : (
                          <span className="text-xs italic text-[#858680]">{t.noComment}</span>
                        )}
                      </td>

                      <td className="max-w-[260px] px-4 py-3.5">
                        {hasReply ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#e5f0e8] px-2 py-0.5 text-[11px] font-semibold text-[#39724b]">
                              <CheckCircle2 size={12} />
                              {t.repliedStatus}
                            </span>
                            <p className="line-clamp-2 whitespace-pre-wrap text-xs leading-5 text-[#555750]">
                              {review.providerReply}
                            </p>
                            {review.providerRepliedAt && (
                              <time
                                dateTime={review.providerRepliedAt}
                                className="block text-[11px] text-[#858680]"
                              >
                                {formatVietnamDateTime(
                                  review.providerRepliedAt,
                                  locale === "vi" ? "vi-VN" : "en-US",
                                  { dateStyle: "medium", timeStyle: "short" },
                                )}
                              </time>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#f8edd9] px-2 py-0.5 text-[11px] font-semibold text-[#93651e]">
                            <Clock size={12} />
                            {t.pendingStatus}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-xs text-[#686a64]">
                        <time dateTime={review.createdAt}>
                          {formatVietnamDateTime(review.createdAt, locale === "vi" ? "vi-VN" : "en-US", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </time>
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setActiveReplyReview(review)}
                          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                            hasReply
                              ? "border border-[#d8d8d1] bg-white text-[#343630] hover:bg-[#f5f5f1]"
                              : "bg-[#39724b] text-white hover:bg-[#2f603e]"
                          }`}
                        >
                          <MessageSquareReply size={14} />
                          {hasReply ? t.editReplyAction : t.replyAction}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-[#eeeeea] px-4 py-3">
          <Pagination
            currentPage={page}
            totalItems={totalReviews}
            itemsPerPage={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      </section>

      <ProviderReviewReplyModal
        review={activeReplyReview}
        onClose={() => setActiveReplyReview(null)}
        onReplied={handleReplied}
      />
    </div>
  );
}
