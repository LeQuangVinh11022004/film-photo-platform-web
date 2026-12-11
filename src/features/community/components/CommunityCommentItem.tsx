"use client";

import type { FormEvent } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { CommunityAuthorAvatar } from "@/features/community/components/CommunityAuthorAvatar";
import { CommunityCharacterCounter } from "@/features/community/components/CommunityCharacterCounter";
import { ExpandableText } from "@/features/community/components/ExpandableText";
import type { CommunityComment } from "@/features/community/types";
import { getDisplayName } from "@/features/community/utils";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";
import { formatVietnamDateTime } from "@/shared/utils/scheduleTimezone";

type CommunityCommentItemProps = {
  comment: CommunityComment;
  canManage: boolean;
  isEditing: boolean;
  editDraft: string;
  savingEdit: boolean;
  maxCommentLength: number;
  onEditDraftChange: (value: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSubmitEdit: (event: FormEvent<HTMLFormElement>) => void;
  onRequestDelete: () => void;
};

export function CommunityCommentItem({
  comment,
  canManage,
  isEditing,
  editDraft,
  savingEdit,
  maxCommentLength,
  onEditDraftChange,
  onStartEdit,
  onCancelEdit,
  onSubmitEdit,
  onRequestDelete,
}: CommunityCommentItemProps) {
  const { locale, messages } = useProviderLanguage();
  const t = messages.community;
  const commenterName = getDisplayName(comment.authorName, t.authorFallback);

  return (
    <li className="flex items-start gap-2.5 rounded-lg bg-white px-3 py-2.5">
      <CommunityAuthorAvatar
        avatarUrl={comment.authorAvatarUrl}
        name={commenterName}
        size="sm"
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#343630]">{commenterName}</span>
            {comment.authorRole && (
              <span className="rounded-full bg-[#f3f4f1] px-1.5 py-0.5 text-[10px] font-medium text-[#686a64]">
                {comment.authorRole}
              </span>
            )}
            <time className="text-[11px] text-[#858680]" dateTime={comment.createdAt}>
              {formatVietnamDateTime(comment.createdAt, locale === "vi" ? "vi-VN" : "en-US", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </time>
          </div>
          {canManage && !isEditing && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onStartEdit}
                aria-label={t.edit}
                title={t.edit}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#555750] transition-colors hover:bg-[#f5f5f1] hover:text-[#292b27]"
              >
                <Pencil size={12} />
                {t.edit}
              </button>
              <button
                type="button"
                onClick={onRequestDelete}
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
        {isEditing ? (
          <form onSubmit={onSubmitEdit} className="mt-2 space-y-2">
            <input
              value={editDraft}
              onChange={(event) => onEditDraftChange(event.target.value)}
              maxLength={maxCommentLength}
              aria-label={t.commentPlaceholder}
              className="w-full rounded-md border border-[#d8d8d1] bg-white px-2.5 py-1.5 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15"
              autoFocus
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CommunityCharacterCounter
                currentLength={editDraft.length}
                maxLength={maxCommentLength}
                label={t.remainingChars}
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onCancelEdit}
                  disabled={savingEdit}
                  className="rounded-md border border-[#d8d8d1] px-2.5 py-1 text-xs font-semibold text-[#454741] hover:bg-[#f5f5f1] disabled:opacity-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={!editDraft.trim() || savingEdit}
                  className="rounded-md bg-[#39724b] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#2f603e] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingEdit ? t.saving : t.saveChanges}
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
}
