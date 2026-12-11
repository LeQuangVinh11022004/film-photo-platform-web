"use client";

import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import axios from "axios";
import { Heart, MessageCircle, Pencil, Plus, Trash2, Users } from "lucide-react";
import {
  createCommunityComment,
  deleteCommunityComment,
  deleteCommunityPost,
  listCommunityComments,
  listCommunityPosts,
  listMyCommunityPosts,
  setCommunityPostLiked,
  updateCommunityComment,
} from "@/features/community/api";
import { CommunityImageLightbox } from "@/features/community/components/CommunityImageLightbox";
import { CommunityPostModal } from "@/features/community/components/CommunityPostModal";
import type { CommunityComment, CommunityPost, CommunityPostImage } from "@/features/community/types";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { PageHeader } from "@/shared/components/PageHeader";
import { Pagination } from "@/shared/components/Pagination";
import { ResolvedImage } from "@/shared/components/ResolvedImage";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import { formatVietnamDateTime } from "@/shared/utils/scheduleTimezone";
import { useAuthStore } from "@/store/authStore";

const pageSize = 10;
const commentPageSize = 50;
const MAX_COMMENT_LENGTH = 2000;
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

function ExpandableText({
  content,
  clampLines,
  seeMoreLabel,
  showLessLabel,
  containerClassName = "mt-2",
  textClassName = "text-sm leading-6 text-[#555750]",
  buttonClassName = "mt-1 text-sm font-semibold text-[#39724b] hover:underline",
}: {
  content: string;
  clampLines: 2 | 3;
  seeMoreLabel: string;
  showLessLabel: string;
  containerClassName?: string;
  textClassName?: string;
  buttonClassName?: string;
}) {
  const paragraphRef = useRef<HTMLParagraphElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [isTruncated, setIsTruncated] = useState(false);
  const clampClass = clampLines === 2 ? "line-clamp-2" : "line-clamp-3";

  useEffect(() => {
    const el = paragraphRef.current;
    if (!el || expanded) return;

    const checkOverflow = () => {
      setIsTruncated(el.scrollHeight > el.clientHeight + 1);
    };

    checkOverflow();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(checkOverflow);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", checkOverflow);
    return () => window.removeEventListener("resize", checkOverflow);
  }, [content, expanded]);

  return (
    <div className={containerClassName}>
      <p
        ref={paragraphRef}
        className={`whitespace-pre-wrap ${textClassName} ${expanded ? "" : clampClass}`}
      >
        {content}
      </p>
      {!expanded && isTruncated && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className={buttonClassName}
        >
          {seeMoreLabel}
        </button>
      )}
      {expanded && (
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className={buttonClassName}
        >
          {showLessLabel}
        </button>
      )}
    </div>
  );
}

export default function ProviderCommunityPage() {
  const revalidationVersion = useApiRevalidationVersion();
  const lastRevalidationVersion = useRef(revalidationVersion);
  const { locale, messages } = useProviderLanguage();
  const t = messages.community;
  const currentUserId = useAuthStore((state) => state.user?.id ?? null);

  const [view, setView] = useState<"feed" | "mine">("feed");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");

  const [postModalOpen, setPostModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<CommunityPost | null>(null);
  const [deletingPost, setDeletingPost] = useState<CommunityPost | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [lightboxState, setLightboxState] = useState<{
    images: CommunityPostImage[];
    initialIndex: number;
  } | null>(null);

  const [expandedPosts, setExpandedPosts] = useState<Set<string>>(new Set());
  const [comments, setComments] = useState<Record<string, CommunityComment[]>>({});
  const [commentPages, setCommentPages] = useState<Record<string, { page: number; totalItems: number }>>({});
  const [commentsLoading, setCommentsLoading] = useState<Record<string, boolean>>({});
  const [commentsError, setCommentsError] = useState<Record<string, string>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [sendingComments, setSendingComments] = useState<Set<string>>(new Set());
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentDraft, setEditingCommentDraft] = useState("");
  const [savingCommentEdit, setSavingCommentEdit] = useState(false);
  const [deletingComment, setDeletingComment] = useState<{
    postId: string;
    comment: CommunityComment;
  } | null>(null);
  const [deletingCommentBusy, setDeletingCommentBusy] = useState(false);
  const [deleteCommentError, setDeleteCommentError] = useState("");
  const [pendingLikes, setPendingLikes] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    const isBackgroundRefresh = lastRevalidationVersion.current !== revalidationVersion;
    lastRevalidationVersion.current = revalidationVersion;
    const load = async () => {
      if (!isBackgroundRefresh) setLoading(true);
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
  }, [page, refreshKey, t.loadError, view, revalidationVersion]);

  const refreshOpenComments = useEffectEvent(async () => {
    for (const postId of expandedPosts) {
      const info = commentPages[postId];
      if (!info) continue;
      try {
        const pages = await Promise.all(
          Array.from({ length: info.page }, (_, index) =>
            listCommunityComments(postId, { page: index + 1, pageSize: commentPageSize }),
          ),
        );
        setComments((current) => ({ ...current, [postId]: pages.flatMap((page) => page.items ?? []) }));
        setCommentPages((current) => ({
          ...current,
          [postId]: { page: info.page, totalItems: pages[0].totalItems ?? 0 },
        }));
        setCommentsError((current) => ({ ...current, [postId]: "" }));
      } catch (error) {
        setCommentsError((current) => ({ ...current, [postId]: errorMessage(error, t.commentsError) }));
      }
    }
  });

  useEffect(() => {
    if (revalidationVersion > 0) void refreshOpenComments();
  }, [revalidationVersion]);

  function changeView(nextView: "feed" | "mine") {
    setView(nextView);
    setPage(1);
    setActionError("");
  }

  function isOwnPost(post: CommunityPost) {
    if (view === "mine") return true;
    if (!currentUserId || !post.userId) return false;
    return post.userId.toLowerCase() === currentUserId.toLowerCase();
  }

  function isOwnComment(comment: CommunityComment) {
    if (comment.isMine) return true;
    if (!currentUserId || !comment.userId) return false;
    return comment.userId.toLowerCase() === currentUserId.toLowerCase();
  }

  function openCreateModal() {
    setEditingPost(null);
    setPostModalOpen(true);
  }

  function openEditModal(post: CommunityPost) {
    setEditingPost(post);
    setPostModalOpen(true);
  }

  function closePostModal() {
    setPostModalOpen(false);
    setEditingPost(null);
  }

  function handlePostSaved(savedPost: CommunityPost, mode: "create" | "edit") {
    setActionError("");
    if (mode === "edit") {
      setPosts((current) =>
        current.map((item) => (item.postId === savedPost.postId ? savedPost : item)),
      );
      return;
    }
    setView("mine");
    setPage(1);
    setRefreshKey((key) => key + 1);
  }

  async function handleConfirmDelete() {
    if (!deletingPost || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteCommunityPost(deletingPost.postId);
      const remainingOnPage = posts.filter((item) => item.postId !== deletingPost.postId);
      setPosts(remainingOnPage);
      setTotalItems((count) => Math.max(0, count - 1));
      setDeletingPost(null);
      if (remainingOnPage.length === 0 && page > 1) {
        setPage((current) => current - 1);
      } else {
        setRefreshKey((key) => key + 1);
      }
    } catch (error) {
      setDeleteError(errorMessage(error, t.deleteError));
    } finally {
      setDeleting(false);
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

  function startEditComment(comment: CommunityComment) {
    setEditingCommentId(comment.commentId);
    setEditingCommentDraft(comment.content ?? "");
  }

  function cancelEditComment() {
    setEditingCommentId(null);
    setEditingCommentDraft("");
  }

  async function handleUpdateComment(
    event: FormEvent<HTMLFormElement>,
    postId: string,
    comment: CommunityComment,
  ) {
    event.preventDefault();
    const trimmedContent = editingCommentDraft.trim();
    if (!trimmedContent || savingCommentEdit) return;

    setCommentsError((current) => ({ ...current, [postId]: "" }));
    setSavingCommentEdit(true);
    try {
      const updated = await updateCommunityComment(postId, comment.commentId, {
        content: trimmedContent,
        parentCommentId: comment.parentCommentId ?? null,
      });
      setComments((current) => ({
        ...current,
        [postId]: (current[postId] ?? []).map((item) =>
          item.commentId === comment.commentId ? updated : item,
        ),
      }));
      cancelEditComment();
    } catch (error) {
      setCommentsError((current) => ({
        ...current,
        [postId]: errorMessage(error, t.updateCommentError),
      }));
    } finally {
      setSavingCommentEdit(false);
    }
  }

  async function handleConfirmDeleteComment() {
    if (!deletingComment || deletingCommentBusy) return;
    const { postId, comment } = deletingComment;
    setDeletingCommentBusy(true);
    setDeleteCommentError("");
    try {
      await deleteCommunityComment(postId, comment.commentId);
      setComments((current) => ({
        ...current,
        [postId]: (current[postId] ?? []).filter((item) => item.commentId !== comment.commentId),
      }));
      setCommentPages((current) => ({
        ...current,
        [postId]: {
          page: current[postId]?.page ?? 1,
          totalItems: Math.max(0, (current[postId]?.totalItems ?? 1) - 1),
        },
      }));
      setPosts((current) =>
        current.map((post) =>
          post.postId === postId
            ? { ...post, commentCount: Math.max(0, post.commentCount - 1) }
            : post,
        ),
      );
      if (editingCommentId === comment.commentId) {
        cancelEditComment();
      }
      setDeletingComment(null);
    } catch (error) {
      setDeleteCommentError(errorMessage(error, t.deleteCommentError));
    } finally {
      setDeletingCommentBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl pb-24">
      <PageHeader eyebrow={messages.common.providerWorkspace} title={t.title} description={t.description} />

      <div className="mb-5 flex gap-2 border-b border-[#e2e4dd]">
        {(["feed", "mine"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => changeView(tab)}
            aria-pressed={view === tab}
            className={`border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${
              view === tab ? "border-[#39724b] text-[#315f40]" : "border-transparent text-[#64665f] hover:text-[#343630]"
            }`}
          >
            {tab === "feed" ? t.feedTab : t.myPostsTab}
          </button>
        ))}
      </div>

      {loadError && <p role="alert" className="mb-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</p>}
      {actionError && <p role="alert" className="mb-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">{actionError}</p>}

      {loading ? (
        <div className="rounded-xl border border-[#e2e4dd] bg-white px-5 py-12 text-center text-sm text-[#64665f]">
          {messages.common.loading}
        </div>
      ) : loadError && posts.length === 0 ? null : posts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#d8d8d1] bg-white px-5 py-12 text-center">
          <Users className="mx-auto mb-3 text-[#6e7069]" size={28} />
          <p className="text-sm text-[#64665f]">{view === "mine" ? t.emptyMine : t.emptyFeed}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const author = displayName(post.authorName, t.authorFallback);
            const canManage = isOwnPost(post);
            const isCommentsOpen = expandedPosts.has(post.postId);
            const pageInfo = commentPages[post.postId];
            const hasMoreComments = pageInfo ? (comments[post.postId]?.length ?? 0) < pageInfo.totalItems : false;
            const sortedImages = [...(post.images ?? [])]
              .filter((image) => Boolean(image.imageUrl))
              .sort((a, b) => a.displayOrder - b.displayOrder);

            return (
              <article key={post.postId} className="overflow-hidden rounded-xl border border-[#e2e4dd] bg-white shadow-sm">
                <div className="p-5">
                  <div className="flex items-start gap-3">
                    {post.authorAvatarUrl ? (
                      <ResolvedImage
                        src={post.authorAvatarUrl}
                        alt={author}
                        className="h-10 w-10 shrink-0 rounded-full border border-[#e2e4dd] object-cover"
                      />
                    ) : (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e5f0e8] text-sm font-semibold text-[#39724b]">
                        {author.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-sm font-semibold text-[#292b27]">{author}</span>
                          {post.authorRole && (
                            <span className="rounded-full bg-[#f3f4f1] px-2 py-0.5 text-[11px] font-medium text-[#686a64]">
                              {post.authorRole}
                            </span>
                          )}
                          <time className="text-xs text-[#6e7069]" dateTime={post.createdAt}>
                            {formatVietnamDateTime(post.createdAt, locale === "vi" ? "vi-VN" : "en-US", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </time>
                        </div>
                        {canManage && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(post)}
                              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#555750] transition-colors hover:bg-[#f5f5f1] hover:text-[#292b27]"
                            >
                              <Pencil size={14} />
                              {t.edit}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError("");
                                setDeletingPost(post);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#a34d42] transition-colors hover:bg-[#fbefed]"
                            >
                              <Trash2 size={14} />
                              {t.delete}
                            </button>
                          </div>
                        )}
                      </div>
                      {post.category && (
                        <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-[#39724b]">
                          {post.category}
                        </p>
                      )}
                      {post.title && <h2 className="mt-2 text-lg font-semibold text-[#292b27]">{post.title}</h2>}
                      {post.content && (
                        <ExpandableText
                          content={post.content}
                          clampLines={3}
                          seeMoreLabel={t.seeMore}
                          showLessLabel={t.showLess}
                        />
                      )}
                    </div>
                  </div>
                  {sortedImages.length > 0 && (
                    <div
                      className={`mt-4 grid gap-1.5 ${sortedImages.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}
                    >
                      {sortedImages.slice(0, 2).map((image, index) => {
                        const isOverflowTile = index === 1 && sortedImages.length >= 3;
                        const remainingCount = sortedImages.length - 2;
                        return (
                          <button
                            key={image.imageId || `${image.imageUrl}-${index}`}
                            type="button"
                            onClick={() =>
                              setLightboxState({
                                images: sortedImages,
                                initialIndex: index,
                              })
                            }
                            className="group relative block overflow-hidden rounded-lg bg-[#f3f4f1] text-left focus:outline-none focus:ring-2 focus:ring-[#39724b]"
                          >
                            <ResolvedImage
                              src={image.imageUrl}
                              alt={image.caption ?? ""}
                              className={`w-full object-cover transition-transform duration-200 group-hover:scale-[1.02] ${
                                sortedImages.length === 1 ? "max-h-[28rem]" : "h-64 sm:h-80"
                              } ${isOverflowTile ? "scale-105 blur-[2px] brightness-75" : ""}`}
                            />
                            {isOverflowTile && (
                              <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                                +{remainingCount}
                              </span>
                            )}
                            {!isOverflowTile && sortedImages.length === 1 && image.caption && (
                              <span className="block px-3 py-2 text-xs text-[#686a64]">{image.caption}</span>
                            )}
                          </button>
                        );
                      })}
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
                      <p className="text-sm text-[#64665f]">{t.loadingComments}</p>
                    )}
                    {commentsError[post.postId] && (
                      <p role="alert" className="mb-3 text-sm text-red-700">{commentsError[post.postId]}</p>
                    )}
                    {comments[post.postId]?.length ? (
                      <ul className="space-y-3">
                        {comments[post.postId].map((comment) => {
                          const commenterName = displayName(comment.authorName, t.authorFallback);
                          const canManageComment = isOwnComment(comment);
                          const isEditingThisComment = editingCommentId === comment.commentId;
                          return (
                            <li key={comment.commentId} className="flex items-start gap-2.5 rounded-lg bg-white px-3 py-2.5">
                              {comment.authorAvatarUrl ? (
                                <ResolvedImage
                                  src={comment.authorAvatarUrl}
                                  alt={commenterName}
                                  className="h-8 w-8 shrink-0 rounded-full border border-[#e2e4dd] object-cover"
                                />
                              ) : (
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e5f0e8] text-xs font-semibold text-[#39724b]">
                                  {commenterName.slice(0, 1).toUpperCase()}
                                </span>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-semibold text-[#343630]">{commenterName}</span>
                                    {comment.authorRole && (
                                      <span className="rounded-full bg-[#f3f4f1] px-1.5 py-0.5 text-[10px] font-medium text-[#686a64]">
                                        {comment.authorRole}
                                      </span>
                                    )}
                                    <time className="text-[11px] text-[#6e7069]" dateTime={comment.createdAt}>
                                      {formatVietnamDateTime(comment.createdAt, locale === "vi" ? "vi-VN" : "en-US", {
                                        dateStyle: "medium",
                                        timeStyle: "short",
                                      })}
                                    </time>
                                  </div>
                                  {canManageComment && !isEditingThisComment && (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => startEditComment(comment)}
                                        aria-label={t.edit}
                                        title={t.edit}
                                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#555750] transition-colors hover:bg-[#f5f5f1] hover:text-[#292b27]"
                                      >
                                        <Pencil size={12} />
                                        {t.edit}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setDeleteCommentError("");
                                          setDeletingComment({ postId: post.postId, comment });
                                        }}
                                        aria-label={t.delete}
                                        title={t.delete}
                                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#a34d42] transition-colors hover:bg-[#fbefed]"
                                      >
                                        <Trash2 size={12} />
                                        {t.delete}
                                      </button>
                                    </div>
                                  )}
                                </div>
                                {isEditingThisComment ? (
                                  <form
                                    onSubmit={(event) => void handleUpdateComment(event, post.postId, comment)}
                                    className="mt-2 space-y-2"
                                  >
                                    <input
                                      value={editingCommentDraft}
                                      onChange={(event) => setEditingCommentDraft(event.target.value)}
                                      maxLength={MAX_COMMENT_LENGTH}
                                      aria-label={t.commentPlaceholder}
                                      className="w-full rounded-md border border-[#d8d8d1] bg-white px-2.5 py-1.5 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15"
                                      autoFocus
                                    />
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span
                                        className={`text-xs tabular-nums ${
                                          MAX_COMMENT_LENGTH - editingCommentDraft.length === 0
                                            ? "text-red-600"
                                            : MAX_COMMENT_LENGTH - editingCommentDraft.length <= 100
                                              ? "text-amber-600"
                                              : "text-[#6e7069]"
                                        }`}
                                      >
                                        {Math.max(0, MAX_COMMENT_LENGTH - editingCommentDraft.length)} {t.remainingChars}
                                      </span>
                                      <div className="flex items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={cancelEditComment}
                                          disabled={savingCommentEdit}
                                          className="rounded-md border border-[#d8d8d1] px-2.5 py-1 text-xs font-semibold text-[#454741] hover:bg-[#f5f5f1] disabled:opacity-50"
                                        >
                                          {t.cancel}
                                        </button>
                                        <button
                                          type="submit"
                                          disabled={!editingCommentDraft.trim() || savingCommentEdit}
                                          className="rounded-md bg-[#39724b] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#2f603e] disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                          {savingCommentEdit ? t.saving : t.saveChanges}
                                        </button>
                                      </div>
                                    </div>
                                  </form>
                                ) : (
                                  comment.content && (
                                    <ExpandableText
                                      content={comment.content}
                                      clampLines={2}
                                      seeMoreLabel={t.seeMore}
                                      showLessLabel={t.showLess}
                                      containerClassName="mt-1"
                                      textClassName="text-sm leading-5 text-[#555750]"
                                      buttonClassName="mt-0.5 text-xs font-semibold text-[#39724b] hover:underline"
                                    />
                                  )
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    ) : !commentsLoading[post.postId] && !commentsError[post.postId] ? (
                      <p className="text-sm text-[#6e7069]">{t.noComments}</p>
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
                    <form onSubmit={(event) => void handleCommentSubmit(event, post.postId)} className="mt-4 space-y-1.5">
                      <div className="flex gap-2">
                        <input
                          value={commentDrafts[post.postId] ?? ""}
                          onChange={(event) =>
                            setCommentDrafts((current) => ({ ...current, [post.postId]: event.target.value }))
                          }
                          maxLength={MAX_COMMENT_LENGTH}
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
                      </div>
                      <p
                        className={`text-right text-xs tabular-nums ${
                          MAX_COMMENT_LENGTH - (commentDrafts[post.postId]?.length ?? 0) === 0
                            ? "text-red-600"
                            : MAX_COMMENT_LENGTH - (commentDrafts[post.postId]?.length ?? 0) <= 100
                              ? "text-amber-600"
                              : "text-[#6e7069]"
                        }`}
                      >
                        {Math.max(0, MAX_COMMENT_LENGTH - (commentDrafts[post.postId]?.length ?? 0))} {t.remainingChars}
                      </p>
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

      <button
        type="button"
        onClick={openCreateModal}
        aria-label={t.newPost}
        title={t.newPost}
        className="fixed right-6 bottom-6 z-40 inline-flex h-14 items-center gap-2 rounded-full bg-[#39724b] px-5 text-sm font-semibold text-white shadow-lg transition-all hover:bg-[#2f603e] hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-[#39724b]/30"
      >
        <Plus size={20} />
        <span className="hidden sm:inline">{t.newPost}</span>
      </button>

      <CommunityPostModal
        open={postModalOpen}
        initialPost={editingPost}
        onClose={closePostModal}
        onSaved={handlePostSaved}
      />

      {lightboxState && (
        <CommunityImageLightbox
          images={lightboxState.images}
          initialIndex={lightboxState.initialIndex}
          onClose={() => setLightboxState(null)}
        />
      )}

      {deletingPost && (
        <ConfirmDeleteDialog
          title={t.deleteTitle}
          description={t.deleteDescription}
          confirmLabel={t.delete}
          cancelLabel={t.cancel}
          error={deleteError}
          confirming={deleting}
          onCancel={() => {
            setDeleteError("");
            setDeletingPost(null);
          }}
          onConfirm={() => void handleConfirmDelete()}
        />
      )}

      {deletingComment && (
        <ConfirmDeleteDialog
          title={t.deleteCommentTitle}
          description={t.deleteCommentDescription}
          confirmLabel={t.delete}
          cancelLabel={t.cancel}
          error={deleteCommentError}
          confirming={deletingCommentBusy}
          onCancel={() => {
            setDeleteCommentError("");
            setDeletingComment(null);
          }}
          onConfirm={() => void handleConfirmDeleteComment()}
        />
      )}
    </div>
  );
}
