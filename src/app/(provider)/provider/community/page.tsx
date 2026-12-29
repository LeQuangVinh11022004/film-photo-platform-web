"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, Users } from "lucide-react";
import {
  deleteCommunityPost,
  listCommunityPosts,
  listMyCommunityPosts,
  setCommunityPostLiked,
} from "@/features/community/api";
import { CommunityImageLightbox } from "@/features/community/components/CommunityImageLightbox";
import { CommunityPostCard } from "@/features/community/components/CommunityPostCard";
import { CommunityPostModal } from "@/features/community/components/CommunityPostModal";
import type { CommunityPost, CommunityPostImage } from "@/features/community/types";
import { getCommunityErrorMessage } from "@/features/community/utils";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { PageHeader } from "@/shared/components/PageHeader";
import { Pagination } from "@/shared/components/Pagination";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { useAuthStore } from "@/store/authStore";

const pageSize = 10;

export default function ProviderCommunityPage() {
  const revalidationVersion = useApiRevalidationVersion();
  const lastRevalidationVersion = useRef(revalidationVersion);
  const silentRefreshRef = useRef(false);
  const { messages } = useProviderLanguage();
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
  const [pendingLikes, setPendingLikes] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    const isBackgroundRefresh =
      lastRevalidationVersion.current !== revalidationVersion ||
      silentRefreshRef.current;
    lastRevalidationVersion.current = revalidationVersion;
    silentRefreshRef.current = false;
    const load = async () => {
      if (!isBackgroundRefresh) setLoading(true);
      setLoadError("");
      try {
        const result =
          view === "mine"
            ? await listMyCommunityPosts({ page, pageSize })
            : await listCommunityPosts({ page, pageSize });
        if (cancelled) return;
        setPosts(result.items ?? []);
        setTotalItems(result.totalItems ?? 0);
      } catch (error) {
        if (!cancelled) {
          setLoadError(getCommunityErrorMessage(error, t.loadError));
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
    const targetPostId = deletingPost.postId;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteCommunityPost(targetPostId);
      const remainingOnPage = posts.filter((item) => item.postId !== targetPostId);
      setPosts(remainingOnPage);
      setTotalItems((count) => Math.max(0, count - 1));
      setDeletingPost(null);
      if (remainingOnPage.length === 0 && page > 1) {
        silentRefreshRef.current = true;
        setPage((current) => current - 1);
      } else {
        silentRefreshRef.current = true;
        setRefreshKey((key) => key + 1);
      }
    } catch (error) {
      setDeleteError(getCommunityErrorMessage(error, t.deleteError));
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
      setPosts((current) =>
        current.map((item) =>
          item.postId === post.postId
            ? {
                ...item,
                isLiked: nextLiked,
                likeCount: Math.max(0, item.likeCount + (nextLiked ? 1 : -1)),
              }
            : item,
        ),
      );
    } catch (error) {
      setActionError(getCommunityErrorMessage(error, t.actionError));
    } finally {
      setPendingLikes((current) => {
        const next = new Set(current);
        next.delete(post.postId);
        return next;
      });
    }
  }

  function handleCommentCountChange(postId: string, delta: number) {
    setPosts((current) =>
      current.map((post) =>
        post.postId === postId
          ? { ...post, commentCount: Math.max(0, post.commentCount + delta) }
          : post,
      ),
    );
  }

  return (
    <div className="mx-auto max-w-5xl pb-24">
      <PageHeader
        eyebrow={messages.common.providerWorkspace}
        title={t.title}
        description={t.description}
      />

      <div className="mb-5 flex gap-2 border-b border-[#e2e4dd]">
        {(["feed", "mine"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => changeView(tab)}
            aria-pressed={view === tab}
            className={`border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${
              view === tab
                ? "border-[#39724b] text-[#315f40]"
                : "border-transparent text-[#777973] hover:text-[#343630]"
            }`}
          >
            {tab === "feed" ? t.feedTab : t.myPostsTab}
          </button>
        ))}
      </div>

      {loadError && (
        <p role="alert" className="mb-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
        </p>
      )}
      {actionError && (
        <p role="alert" className="mb-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">
          {actionError}
        </p>
      )}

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
          {posts.map((post) => (
            <CommunityPostCard
              key={post.postId}
              post={post}
              canManage={isOwnPost(post)}
              currentUserId={currentUserId}
              isLikePending={pendingLikes.has(post.postId)}
              onEdit={openEditModal}
              onDelete={(targetPost) => {
                setDeleteError("");
                setDeletingPost(targetPost);
              }}
              onToggleLike={(targetPost) => void toggleLike(targetPost)}
              onOpenLightbox={(images, initialIndex) =>
                setLightboxState({ images, initialIndex })
              }
              onCommentCountChange={handleCommentCountChange}
            />
          ))}
          <div className="rounded-xl border border-[#e2e4dd] bg-white px-4 py-3">
            <Pagination
              currentPage={page}
              totalItems={totalItems}
              itemsPerPage={pageSize}
              onPageChange={setPage}
            />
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
    </div>
  );
}
