"use client";

import { useEffect, useState, type FormEvent } from "react";
import axios from "axios";
import { Heart, MessageCircle, Send, Users } from "lucide-react";
import { createCommunityComment, createCommunityPost, listCommunityComments, listCommunityPosts, listMyCommunityPosts, setCommunityPostLiked } from "@/features/community/api";
import type { CommunityComment, CommunityPost } from "@/features/community/types";
import { Pagination } from "@/shared/components/Pagination";
import { PageHeader } from "@/shared/components/PageHeader";
import { ResolvedImage } from "@/shared/components/ResolvedImage";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { formatVietnamDateTime } from "@/shared/utils/scheduleTimezone";

const pageSize = 10;
const commentPageSize = 50;
const fieldClassName =
  "w-full rounded-md border border-[#d8d8d1] bg-white px-3 py-2.5 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

function errorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { detail?: string; message?: string; title?: string } | undefined;
    return data?.message ?? data?.detail ?? data?.title ?? fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

function displayName(name: string | null, fallback: string) {
  return name?.trim() || fallback;
}

export function CommunityPage() {
  const { locale, messages } = useProviderLanguage();
  const t = messages.community;
  const [view, setView] = useState<"feed" | "mine">("feed");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [content, setContent] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [expandedPosts, setExpandedPosts] = useState<Set<string>>(new Set());
  const [comments, setComments] = useState<Record<string, CommunityComment[]>>({});
  const [commentPages, setCommentPages] = useState<Record<string, { page: number; totalItems: number }>>({});
  const [commentsLoading, setCommentsLoading] = useState<Record<string, boolean>>({});
  const [commentsError, setCommentsError] = useState<Record<string, string>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [sendingComments, setSendingComments] = useState<Set<string>>(new Set());
  const [pendingLikes, setPendingLikes] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setLoadError("");
      try {
        const result = view === "mine"
          ? await listMyCommunityPosts({ page, pageSize })
          : await listCommunityPosts({ page, pageSize });
        if (cancelled) return;
        setPosts(result.items ?? []);
        setTotalItems(result.totalItems ?? 0);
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
  }, [page, refreshKey, t.loadError, view]);

  function changeView(nextView: "feed" | "mine") {
    setView(nextView);
    setPage(1);
    setActionError("");
  }

  async function handlePublish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError("");
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    if (!trimmedTitle || !trimmedContent) return;

    setPublishing(true);
    try {
      await createCommunityPost({
        title: trimmedTitle,
        content: trimmedContent,
        category: category.trim() || null,
      });
      setTitle("");
      setCategory("");
      setContent("");
      setView("mine");
      setPage(1);
      setRefreshKey((key) => key + 1);
    } catch (error) {
      setActionError(errorMessage(error, t.publishError));
    } finally {
      setPublishing(false);
    }
  }

  async function toggleLike(post: CommunityPost) {
    if (pendingLikes.has(post.postId)) return;
    setActionError("");
    setPendingLikes((current) => new Set(current).add(post.postId));
    const nextLiked = !post.isLiked;
    try {
      await setCommunityPostLiked(post.postId, nextLiked);
      setPosts((current) => current.map((item) => item.postId === post.postId
        ? { ...item, isLiked: nextLiked, likeCount: Math.max(0, item.likeCount + (nextLiked ? 1 : -1)) }
        : item));
    } catch (error) {
      setActionError(errorMessage(error, t.actionError));
    } finally {
      setPendingLikes((current) => {
        const next = new Set(current);
        next.delete(post.postId);
        return next;
      });
    }
  }

  async function toggleComments(postId: string) {
    const isExpanded = expandedPosts.has(postId);
    setExpandedPosts((current) => {
      const next = new Set(current);
      if (isExpanded) next.delete(postId);
      else next.add(postId);
      return next;
    });
    if (isExpanded || comments[postId]) return;

    setCommentsLoading((current) => ({ ...current, [postId]: true }));
    setCommentsError((current) => ({ ...current, [postId]: "" }));
    try {
      const result = await listCommunityComments(postId, { page: 1, pageSize: commentPageSize });
      setComments((current) => ({ ...current, [postId]: result.items ?? [] }));
      setCommentPages((current) => ({ ...current, [postId]: { page: 1, totalItems: result.totalItems ?? 0 } }));
    } catch (error) {
      setCommentsError((current) => ({ ...current, [postId]: errorMessage(error, t.commentsError) }));
    } finally {
      setCommentsLoading((current) => ({ ...current, [postId]: false }));
    }
  }

  async function loadMoreComments(postId: string) {
    const currentPage = commentPages[postId]?.page ?? 1;
    setCommentsLoading((current) => ({ ...current, [postId]: true }));
    setCommentsError((current) => ({ ...current, [postId]: "" }));
    try {
      const result = await listCommunityComments(postId, { page: currentPage + 1, pageSize: commentPageSize });
      setComments((current) => ({ ...current, [postId]: [...(current[postId] ?? []), ...(result.items ?? [])] }));
      setCommentPages((current) => ({
        ...current,
        [postId]: { page: currentPage + 1, totalItems: result.totalItems ?? current[postId]?.totalItems ?? 0 },
      }));
    } catch (error) {
      setCommentsError((current) => ({ ...current, [postId]: errorMessage(error, t.commentsError) }));
    } finally {
      setCommentsLoading((current) => ({ ...current, [postId]: false }));
    }
  }

  async function handleCommentSubmit(event: FormEvent<HTMLFormElement>, postId: string) {
    event.preventDefault();
    const trimmedContent = commentDrafts[postId]?.trim() ?? "";
    if (!trimmedContent || sendingComments.has(postId)) return;
    setCommentsError((current) => ({ ...current, [postId]: "" }));
    setSendingComments((current) => new Set(current).add(postId));
    try {
      const created = await createCommunityComment(postId, { content: trimmedContent });
      setComments((current) => ({ ...current, [postId]: [...(current[postId] ?? []), created] }));
      setCommentPages((current) => ({
        ...current,
        [postId]: {
          page: current[postId]?.page ?? 1,
          totalItems: (current[postId]?.totalItems ?? 0) + 1,
        },
      }));
      setPosts((current) => current.map((post) => post.postId === postId
        ? { ...post, commentCount: post.commentCount + 1 }
        : post));
      setCommentDrafts((current) => ({ ...current, [postId]: "" }));
    } catch (error) {
      setCommentsError((current) => ({ ...current, [postId]: errorMessage(error, t.commentError) }));
    } finally {
      setSendingComments((current) => {
        const next = new Set(current);
        next.delete(postId);
        return next;
      });
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader eyebrow={messages.common.providerWorkspace} title={t.title} description={t.description} />

      <form onSubmit={handlePublish} className="mb-6 rounded-xl border border-[#e2e4dd] bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-base font-semibold text-[#292b27]">{t.createTitle}</h2>
        <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
          <label className="block text-sm font-medium text-[#555750]">
            {t.titleLabel}
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={255}
              placeholder={t.titlePlaceholder}
              className={`${fieldClassName} mt-1.5`}
              required
            />
          </label>
          <label className="block text-sm font-medium text-[#555750]">
            {t.categoryLabel}
            <input
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              maxLength={100}
              placeholder={t.categoryPlaceholder}
              className={`${fieldClassName} mt-1.5`}
            />
          </label>
        </div>
        <label className="mt-4 block text-sm font-medium text-[#555750]">
          {t.contentLabel}
          <textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder={t.contentPlaceholder}
            rows={4}
            className={`${fieldClassName} mt-1.5 resize-y`}
            required
          />
        </label>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="submit"
            disabled={publishing || !title.trim() || !content.trim()}
            className="ml-auto inline-flex items-center gap-2 rounded-md bg-[#39724b] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2f603e] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send size={15} />
            {publishing ? t.publishing : t.publish}
          </button>
        </div>
      </form>

      <div className="mb-5 flex gap-2 border-b border-[#e2e4dd]">
        {(["feed", "mine"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => changeView(tab)}
            aria-pressed={view === tab}
            className={`border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${
              view === tab ? "border-[#39724b] text-[#315f40]" : "border-transparent text-[#777973] hover:text-[#343630]"
            }`}
          >
            {tab === "feed" ? t.feedTab : t.myPostsTab}
          </button>
        ))}
      </div>

      {loadError && <p role="alert" className="mb-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</p>}
      {actionError && <p role="alert" className="mb-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">{actionError}</p>}

      {loading ? (
        <div className="rounded-xl border border-[#e2e4dd] bg-white px-5 py-12 text-center text-sm text-[#777973]">
          {messages.common.loading}
        </div>
      ) : loadError ? null : posts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#d8d8d1] bg-white px-5 py-12 text-center">
          <Users className="mx-auto mb-3 text-[#858680]" size={28} />
          <p className="text-sm text-[#777973]">{view === "mine" ? t.emptyMine : t.emptyFeed}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const author = displayName(post.authorName, t.authorFallback);
            const isCommentsOpen = expandedPosts.has(post.postId);
            const pageInfo = commentPages[post.postId];
            const hasMoreComments = pageInfo ? (comments[post.postId]?.length ?? 0) < pageInfo.totalItems : false;
            return (
              <article key={post.postId} className="overflow-hidden rounded-xl border border-[#e2e4dd] bg-white shadow-sm">
                <div className="p-5">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e5f0e8] text-sm font-semibold text-[#39724b]">
                      {author.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm font-semibold text-[#292b27]">{author}</span>
                        {post.authorRole && <span className="rounded-full bg-[#f3f4f1] px-2 py-0.5 text-[11px] font-medium text-[#686a64]">{post.authorRole}</span>}
                        <time className="text-xs text-[#858680]" dateTime={post.createdAt}>
                          {formatVietnamDateTime(post.createdAt, locale === "vi" ? "vi-VN" : "en-US", { dateStyle: "medium", timeStyle: "short" })}
                        </time>
                      </div>
                      {post.category && <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-[#39724b]">{post.category}</p>}
                      {post.title && <h2 className="mt-2 text-lg font-semibold text-[#292b27]">{post.title}</h2>}
                      {post.content && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#555750]">{post.content}</p>}
                    </div>
                  </div>
                  {!!post.images?.length && (
                    <div className="mt-4 grid gap-2 sm:grid-cols-2">
                      {post.images.map((image) => image.imageUrl ? (
                        <ResolvedImage
                          key={image.imageId}
                          src={image.imageUrl}
                          alt={image.caption ?? ""}
                          className="max-h-96 w-full rounded-lg bg-[#f3f4f1] object-cover"
                        />
                      ) : null)}
                    </div>
                  )}
                  <div className="mt-5 flex items-center gap-2 border-t border-[#eeeeea] pt-3">
                    <button
                      type="button"
                      onClick={() => void toggleLike(post)}
                      disabled={pendingLikes.has(post.postId)}
                      aria-pressed={post.isLiked}
                      className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${
                        post.isLiked ? "text-rose-600 hover:bg-rose-50" : "text-[#686a64] hover:bg-[#f5f5f1]"
                      }`}
                    >
                      <Heart size={17} fill={post.isLiked ? "currentColor" : "none"} />
                      {post.isLiked ? t.unlike : t.like} <span>{post.likeCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleComments(post.postId)}
                      aria-expanded={isCommentsOpen}
                      className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-[#686a64] transition-colors hover:bg-[#f5f5f1]"
                    >
                      <MessageCircle size={17} />
                      {t.comments} <span>{post.commentCount}</span>
                    </button>
                  </div>
                </div>

                {isCommentsOpen && (
                  <div className="border-t border-[#eeeeea] bg-[#fbfbf9] px-5 py-4">
                    {commentsLoading[post.postId] && !comments[post.postId] && (
                      <p className="text-sm text-[#777973]">{t.loadingComments}</p>
                    )}
                    {commentsError[post.postId] && <p role="alert" className="mb-3 text-sm text-red-700">{commentsError[post.postId]}</p>}
                    {comments[post.postId]?.length ? (
                      <ul className="space-y-3">
                        {comments[post.postId].map((comment) => (
                          <li key={comment.commentId} className="rounded-lg bg-white px-3 py-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-[#343630]">{displayName(comment.authorName, t.authorFallback)}</span>
                              {comment.authorRole && <span className="text-[11px] text-[#858680]">{comment.authorRole}</span>}
                              <time className="text-[11px] text-[#858680]" dateTime={comment.createdAt}>
                                {formatVietnamDateTime(comment.createdAt, locale === "vi" ? "vi-VN" : "en-US", { dateStyle: "medium", timeStyle: "short" })}
                              </time>
                            </div>
                            {comment.content && <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-[#555750]">{comment.content}</p>}
                          </li>
                        ))}
                      </ul>
                    ) : !commentsLoading[post.postId] && !commentsError[post.postId] ? (
                      <p className="text-sm text-[#858680]">{t.noComments}</p>
                    ) : null}
                    {hasMoreComments && (
                      <button
                        type="button"
                        onClick={() => void loadMoreComments(post.postId)}
                        disabled={commentsLoading[post.postId]}
                        className="mt-3 text-sm font-medium text-[#39724b] hover:underline disabled:opacity-50"
                      >
                        {t.loadMoreComments}
                      </button>
                    )}
                    <form onSubmit={(event) => void handleCommentSubmit(event, post.postId)} className="mt-4 flex gap-2">
                      <input
                        value={commentDrafts[post.postId] ?? ""}
                        onChange={(event) => setCommentDrafts((current) => ({ ...current, [post.postId]: event.target.value }))}
                        maxLength={2000}
                        placeholder={t.commentPlaceholder}
                        className={fieldClassName}
                        aria-label={t.commentPlaceholder}
                      />
                      <button
                        type="submit"
                        disabled={!commentDrafts[post.postId]?.trim() || sendingComments.has(post.postId)}
                        className="shrink-0 rounded-md bg-[#39724b] px-3 text-sm font-semibold text-white hover:bg-[#2f603e] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {t.sendComment}
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
          <div className="rounded-xl border border-[#e2e4dd] bg-white px-4 py-3">
            <Pagination currentPage={page} totalItems={totalItems} itemsPerPage={pageSize} onPageChange={setPage} />
          </div>
        </div>
      )}
    </div>
  );
}
