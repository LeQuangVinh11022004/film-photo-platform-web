"use client";

import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Eye, Heart, MessageSquare, Trash2, X } from "lucide-react";
import { PageHeader } from "@/shared/components/PageHeader";
import { AdminPagination } from "@/shared/components/AdminPagination";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { ResolvedImage } from "@/shared/components/ResolvedImage";
import { showAdminToast } from "@/features/admin-notification/toast";
import {
  deleteCommunityPost,
  listCommunityPosts,
} from "@/features/community/api";
import type { CommunityPost } from "@/features/community/types";
import { useAdminLanguage } from "@/shared/providers/AdminLanguageProvider";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import type { PagedResponse } from "@/types";

const pageSize = 8;
const fieldClassName =
  "h-10 rounded-md border border-[#d8d8d1] bg-white px-3 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    return data?.message ?? "Could not load community contents.";
  }
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

function formatDate(value: string, locale: "en" | "vi") {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function AdminContentsPage() {
  const revalidationVersion = useApiRevalidationVersion();
  const { locale, messages } = useAdminLanguage();
  const isVi = locale === "vi";

  const [result, setResult] = useState<PagedResponse<CommunityPost> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedPost, setSelectedPost] = useState<CommunityPost | null>(null);
  const [pendingDelete, setPendingDelete] = useState<CommunityPost | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listCommunityPosts({
      category: category || undefined,
      page,
      pageSize,
    })
      .then((data) => {
        if (!cancelled) {
          setResult(data);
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
  }, [category, page, reloadKey, revalidationVersion]);

  const posts = useMemo(() => result?.items ?? [], [result?.items]);
  const categories = useMemo(() => {
    const set = new Set<string>();
    posts.forEach((post) => {
      if (post.category) set.add(post.category);
    });
    return Array.from(set).sort();
  }, [posts]);

  const filteredPosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return posts;
    return posts.filter((post) =>
      `${post.postId} ${post.title} ${post.content} ${post.authorName} ${post.category}`
        .toLowerCase()
        .includes(q),
    );
  }, [posts, query]);

  const totalLikes = useMemo(
    () => posts.reduce((sum, post) => sum + (post.likeCount ?? 0), 0),
    [posts],
  );
  const totalComments = useMemo(
    () => posts.reduce((sum, post) => sum + (post.commentCount ?? 0), 0),
    [posts],
  );

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteCommunityPost(pendingDelete.postId);
      if (selectedPost?.postId === pendingDelete.postId) {
        setSelectedPost(null);
      }
      showAdminToast({
        title: isVi ? "Đã xóa bài viết" : "Post removed",
        message: pendingDelete.title ?? pendingDelete.postId,
        tone: "warning",
      });
      setPendingDelete(null);
      setLoading(true);
      setReloadKey((k) => k + 1);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-375">
      <PageHeader
        eyebrow={messages.common.adminWorkspace}
        title={messages.nav.contents}
        description={
          isVi
            ? "Quản lý và kiểm duyệt các bài viết, hình ảnh và thảo luận trong cộng đồng."
            : "Manage and moderate posts, photos, and discussions published in the community."
        }
      />

      <section
        aria-label={messages.nav.contents}
        className="mt-3 grid gap-3 sm:grid-cols-3"
      >
        {[
          {
            label: isVi ? "Tổng bài viết" : "Total community posts",
            value: String(result?.totalItems ?? 0),
          },
          {
            label: isVi ? "Lượt thích (trang này)" : "Likes (this page)",
            value: String(totalLikes),
          },
          {
            label: isVi ? "Bình luận (trang này)" : "Comments (this page)",
            value: String(totalComments),
          },
        ].map((metric) => (
          <article
            key={metric.label}
            className="rounded-lg border border-[#e0e0da] bg-white p-4"
          >
            <p className="text-sm text-[#686a64]">{metric.label}</p>
            <p className="mt-2 text-2xl font-semibold text-[#20221f]">
              {metric.value}
            </p>
          </article>
        ))}
      </section>

      {error && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#e6c3bd] bg-[#fbefed] px-4 py-3 text-sm text-[#9c4339]"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setError("");
              setReloadKey((k) => k + 1);
            }}
            className="rounded-md bg-[#9c4339] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
          >
            {isVi ? "Thử lại" : "Retry"}
          </button>
        </div>
      )}

      <section className="mt-4 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#e8e8e2] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h2 className="text-base font-semibold text-[#20221f]">
              {isVi ? "Danh sách bài viết cộng đồng" : "Community posts"}
            </h2>
            <p className="mt-1 text-sm text-[#777973]">
              {result?.totalItems ?? 0} {isVi ? "bài viết" : "posts"}
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-[minmax(220px,300px)_180px]">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={
                isVi
                  ? "Tìm tiêu đề, tác giả, nội dung..."
                  : "Search title, author, content..."
              }
              aria-label={messages.common.search}
              className={fieldClassName}
            />
            <select
              value={category}
              onChange={(event) => {
                setLoading(true);
                setCategory(event.target.value);
                setPage(1);
              }}
              aria-label={isVi ? "Lọc theo danh mục" : "Filter by category"}
              className={fieldClassName}
            >
              <option value="">
                {isVi ? "Tất cả danh mục" : "All categories"}
              </option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-220 border-collapse text-left">
            <thead className="bg-[#f8f8f5] text-xs font-semibold uppercase tracking-[0.08em] text-[#777973]">
              <tr>
                <th className="px-5 py-3">{isVi ? "Bài viết" : "Post"}</th>
                <th className="px-4 py-3">{isVi ? "Tác giả" : "Author"}</th>
                <th className="px-4 py-3">{isVi ? "Danh mục" : "Category"}</th>
                <th className="px-4 py-3">{isVi ? "Tương tác" : "Engagement"}</th>
                <th className="px-4 py-3">{isVi ? "Ngày đăng" : "Created"}</th>
                <th className="px-5 py-3 text-right">
                  {isVi ? "Thao tác" : "Actions"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eeeeea]">
              {loading && !result ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-12 text-center text-sm text-[#777973]"
                  >
                    {messages.common.loading}
                  </td>
                </tr>
              ) : filteredPosts.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-12 text-center text-sm text-[#777973]"
                  >
                    {isVi
                      ? "Không tìm thấy bài viết cộng đồng nào."
                      : "No community posts found."}
                  </td>
                </tr>
              ) : (
                filteredPosts.map((post) => (
                  <tr key={post.postId} className="hover:bg-[#fcfcfa]">
                    <td className="max-w-sm px-5 py-3.5">
                      <p className="truncate text-sm font-semibold text-[#292b27]">
                        {post.title}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-[#777973]">
                        {post.content}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-sm text-[#4c4e48]">
                      {post.authorName}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span className="rounded-full bg-[#e5f0e8] px-2.5 py-1 text-xs font-semibold text-[#39724b]">
                        {post.category || (isVi ? "Chung" : "General")}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-sm text-[#686a64]">
                      <span className="inline-flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Heart size={14} /> {post.likeCount}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare size={14} /> {post.commentCount}
                        </span>
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-sm text-[#686a64]">
                      {formatDate(post.createdAt, locale)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedPost(post)}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#d8d8d1] px-2.5 text-xs font-semibold text-[#343630] hover:bg-[#f5f5f1]"
                        >
                          <Eye size={14} />
                          {isVi ? "Xem" : "View"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(post)}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#f0d3cf] px-2.5 text-xs font-semibold text-[#a34d42] hover:bg-[#fbefed]"
                        >
                          <Trash2 size={14} />
                          {isVi ? "Xóa" : "Delete"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <AdminPagination
          page={page}
          pageSize={pageSize}
          total={result?.totalItems ?? 0}
          onPageChange={(nextPage) => {
            setLoading(true);
            setPage(nextPage);
          }}
          messages={messages.common}
        />
      </section>

      {selectedPost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/40 p-4"
          onClick={() => setSelectedPost(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="community-post-detail-title"
            className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-lg border border-[#e0e0da] bg-white p-6 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#777973]">
                  {selectedPost.category || "General"} · {selectedPost.authorName}
                </p>
                <h2
                  id="community-post-detail-title"
                  className="mt-1 text-xl font-semibold text-[#20221f]"
                >
                  {selectedPost.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label={messages.common.close}
                onClick={() => setSelectedPost(null)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#777973] hover:bg-[#f0f0ec]"
              >
                <X size={17} />
              </button>
            </div>

            <p className="mt-4 whitespace-pre-wrap rounded-md bg-[#f8f8f5] p-4 text-sm leading-6 text-[#4c4e48]">
              {selectedPost.content}
            </p>

            {selectedPost.images && selectedPost.images.length > 0 && (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {selectedPost.images.map((image, idx) => (
                  <div
                    key={image.imageId ?? idx}
                    className="overflow-hidden rounded-md border border-[#e0e0da]"
                  >
                    <ResolvedImage
                      src={image.imageUrl ?? undefined}
                      alt={selectedPost.title ?? "Community image"}
                      className="h-32 w-full object-cover"
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="mt-5 flex items-center justify-between border-t border-[#eeeeea] pt-4 text-xs text-[#777973]">
              <span>{formatDate(selectedPost.createdAt, locale)}</span>
              <button
                type="button"
                onClick={() => setPendingDelete(selectedPost)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#f0d3cf] px-3 text-sm font-semibold text-[#a34d42] hover:bg-[#fbefed]"
              >
                <Trash2 size={15} />
                {isVi ? "Xóa bài viết" : "Delete post"}
              </button>
            </div>
          </section>
        </div>
      )}

      {pendingDelete && (
        <ConfirmDeleteDialog
          title={isVi ? "Xóa bài viết cộng đồng?" : "Delete community post?"}
          description={
            isVi
              ? `Bài viết “${pendingDelete.title}” sẽ bị xóa vĩnh viễn.`
              : `“${pendingDelete.title}” will be permanently deleted.`
          }
          confirming={deleting}
          onCancel={() => {
            if (!deleting) setPendingDelete(null);
          }}
          onConfirm={() => void handleConfirmDelete()}
        />
      )}
    </div>
  );
}
