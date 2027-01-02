"use client";

import { useState } from "react";
import { EyeOff, Heart, MessageCircle, Pencil, Trash2 } from "lucide-react";
import { CommunityAuthorAvatar } from "@/features/community/components/CommunityAuthorAvatar";
import { CommunityCommentSection } from "@/features/community/components/CommunityCommentSection";
import { CommunityPostImageGrid } from "@/features/community/components/CommunityPostImageGrid";
import { ExpandableText } from "@/features/community/components/ExpandableText";
import type { CommunityPost, CommunityPostImage } from "@/features/community/types";
import { getDisplayName } from "@/features/community/utils";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { formatVietnamDateTime } from "@/shared/utils/scheduleTimezone";

type CommunityPostCardProps = {
  post: CommunityPost;
  canManage: boolean;
  currentUserId: string | null;
  isLikePending: boolean;
  onEdit: (post: CommunityPost) => void;
  onDelete: (post: CommunityPost) => void;
  onToggleLike: (post: CommunityPost) => void;
  onOpenLightbox: (images: CommunityPostImage[], initialIndex: number) => void;
  onCommentCountChange: (postId: string, delta: number) => void;
};

export function CommunityPostCard({
  post,
  canManage,
  currentUserId,
  isLikePending,
  onEdit,
  onDelete,
  onToggleLike,
  onOpenLightbox,
  onCommentCountChange,
}: CommunityPostCardProps) {
  const { locale, messages } = useProviderLanguage();
  const t = messages.community;
  const [isCommentsOpen, setIsCommentsOpen] = useState(false);

  const author = getDisplayName(post.authorName, t.authorFallback);
  const isHidden = (post.status ?? "").toUpperCase() === "HIDDEN";

  return (
    <article className="overflow-hidden rounded-xl border border-[#e2e4dd] bg-white shadow-sm">
      <div className="p-5">
        <div className="flex items-start gap-3">
          <CommunityAuthorAvatar avatarUrl={post.authorAvatarUrl} name={author} size="md" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-sm font-semibold text-[#292b27]">{author}</span>
                {post.authorRole && (
                  <span className="rounded-full bg-[#f3f4f1] px-2 py-0.5 text-[11px] font-medium text-[#686a64]">
                    {post.authorRole}
                  </span>
                )}
                <time className="text-xs text-[#858680]" dateTime={post.createdAt}>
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
                    onClick={() => onEdit(post)}
                    className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#555750] transition-colors hover:bg-[#f5f5f1] hover:text-[#292b27]"
                  >
                    <Pencil size={14} />
                    {t.edit}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(post)}
                    className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#a34d42] transition-colors hover:bg-[#fbefed]"
                  >
                    <Trash2 size={14} />
                    {t.delete}
                  </button>
                </div>
              )}
            </div>
            {!isHidden && (
              <>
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
              </>
            )}
          </div>
        </div>

        {isHidden ? (
          <div className="mt-4 flex items-start gap-3 rounded-lg border border-[#e6e7e1] bg-[#f8f8f5] px-4 py-3.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e9eae4] text-[#64665f]">
              <EyeOff size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#292b27]">
                Nội dung này hiện không hiển thị
              </p>
              <p className="mt-0.5 text-xs leading-5 text-[#64665f]">
                Bài viết này đã bị ẩn hoặc không còn khả dụng.
              </p>
            </div>
          </div>
        ) : (
          <>
            <CommunityPostImageGrid images={post.images} onSelectImage={onOpenLightbox} />

            <div className="mt-5 flex items-center gap-2 border-t border-[#eeeeea] pt-3">
              <button
                type="button"
                onClick={() => onToggleLike(post)}
                disabled={isLikePending}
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
                onClick={() => setIsCommentsOpen((open) => !open)}
                aria-expanded={isCommentsOpen}
                className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-[#686a64] transition-colors hover:bg-[#f5f5f1]"
              >
                <MessageCircle size={17} />
                {t.comments} <span>{post.commentCount}</span>
              </button>
            </div>
          </>
        )}
      </div>

      {!isHidden && isCommentsOpen && (
        <CommunityCommentSection
          postId={post.postId}
          currentUserId={currentUserId}
          onCommentCountChange={(delta) => onCommentCountChange(post.postId, delta)}
        />
      )}
    </article>
  );
}
