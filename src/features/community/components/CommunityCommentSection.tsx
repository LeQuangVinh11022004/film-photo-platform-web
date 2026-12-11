"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  createCommunityComment,
  deleteCommunityComment,
  listCommunityComments,
  updateCommunityComment,
} from "@/features/community/api";
import { CommunityCharacterCounter } from "@/features/community/components/CommunityCharacterCounter";
import { CommunityCommentItem } from "@/features/community/components/CommunityCommentItem";
import type { CommunityComment } from "@/features/community/types";
import { getCommunityErrorMessage } from "@/features/community/utils";
import { ConfirmDeleteDialog } from "@/shared/components/ConfirmDeleteDialog";
import { useApiRevalidationVersion } from "@/shared/hooks/useSmartApiRevalidation";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";

const COMMENT_PAGE_SIZE = 50;
const MAX_COMMENT_LENGTH = 2000;
const fieldClassName =
  "w-full rounded-md border border-[#d8d8d1] bg-white px-3 py-2.5 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

type CommunityCommentSectionProps = {
  postId: string;
  currentUserId: string | null;
  onCommentCountChange: (delta: number) => void;
};

export function CommunityCommentSection({
  postId,
  currentUserId,
  onCommentCountChange,
}: CommunityCommentSectionProps) {
  const revalidationVersion = useApiRevalidationVersion();
  const lastRevalidationVersion = useRef(revalidationVersion);
  const { messages } = useProviderLanguage();
  const t = messages.community;

  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [pageInfo, setPageInfo] = useState<{ page: number; totalItems: number } | null>(null);
  const pageInfoRef = useRef(pageInfo);
  useEffect(() => {
    pageInfoRef.current = pageInfo;
  }, [pageInfo]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentDraft, setEditingCommentDraft] = useState("");
  const [savingCommentEdit, setSavingCommentEdit] = useState(false);

  const [deletingComment, setDeletingComment] = useState<CommunityComment | null>(null);
  const [deletingCommentBusy, setDeletingCommentBusy] = useState(false);
  const [deleteCommentError, setDeleteCommentError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const loadInitial = async () => {
      setLoading(true);
      setError("");
      try {
        const result = await listCommunityComments(postId, {
          page: 1,
          pageSize: COMMENT_PAGE_SIZE,
        });
        if (cancelled) return;
        setComments(result.items ?? []);
        setPageInfo({ page: 1, totalItems: result.totalItems ?? 0 });
        setLoaded(true);
      } catch (err) {
        if (!cancelled) {
          setError(getCommunityErrorMessage(err, t.commentsError));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, [postId, t.commentsError]);

  useEffect(() => {
    if (lastRevalidationVersion.current === revalidationVersion) return;
    lastRevalidationVersion.current = revalidationVersion;
    const currentPageInfo = pageInfoRef.current;
    if (revalidationVersion <= 0 || !currentPageInfo) return;

    let cancelled = false;
    const refresh = async () => {
      try {
        const pages = await Promise.all(
          Array.from({ length: currentPageInfo.page }, (_, index) =>
            listCommunityComments(postId, { page: index + 1, pageSize: COMMENT_PAGE_SIZE }),
          ),
        );
        if (cancelled) return;
        setComments(pages.flatMap((page) => page.items ?? []));
        setPageInfo({ page: currentPageInfo.page, totalItems: pages[0].totalItems ?? 0 });
        setError("");
      } catch (err) {
        if (!cancelled) {
          setError(getCommunityErrorMessage(err, t.commentsError));
        }
      }
    };
    void refresh();
    return () => {
      cancelled = true;
    };
  }, [postId, revalidationVersion, t.commentsError]);

  function isOwnComment(comment: CommunityComment) {
    if (comment.isMine) return true;
    if (!currentUserId || !comment.userId) return false;
    return comment.userId.toLowerCase() === currentUserId.toLowerCase();
  }

  async function handleLoadMore() {
    const currentPage = pageInfo?.page ?? 1;
    setLoading(true);
    setError("");
    try {
      const result = await listCommunityComments(postId, {
        page: currentPage + 1,
        pageSize: COMMENT_PAGE_SIZE,
      });
      setComments((current) => [...current, ...(result.items ?? [])]);
      setPageInfo((current) => ({
        page: currentPage + 1,
        totalItems: result.totalItems ?? current?.totalItems ?? 0,
      }));
    } catch (err) {
      setError(getCommunityErrorMessage(err, t.commentsError));
    } finally {
      setLoading(false);
    }
  }

  async function handleCommentSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedContent = draft.trim();
    if (!trimmedContent || sending) return;
    setError("");
    setSending(true);
    try {
      const created = await createCommunityComment(postId, { content: trimmedContent });
      setComments((current) => [...current, created]);
      setPageInfo((current) => ({
        page: current?.page ?? 1,
        totalItems: (current?.totalItems ?? 0) + 1,
      }));
      setLoaded(true);
      onCommentCountChange(1);
      setDraft("");
    } catch (err) {
      setError(getCommunityErrorMessage(err, t.commentError));
    } finally {
      setSending(false);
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

  async function handleUpdateComment(event: FormEvent<HTMLFormElement>, comment: CommunityComment) {
    event.preventDefault();
    const trimmedContent = editingCommentDraft.trim();
    if (!trimmedContent || savingCommentEdit) return;

    setError("");
    setSavingCommentEdit(true);
    try {
      const updated = await updateCommunityComment(postId, comment.commentId, {
        content: trimmedContent,
        parentCommentId: comment.parentCommentId ?? null,
      });
      setComments((current) =>
        current.map((item) => (item.commentId === comment.commentId ? updated : item)),
      );
      cancelEditComment();
    } catch (err) {
      setError(getCommunityErrorMessage(err, t.updateCommentError));
    } finally {
      setSavingCommentEdit(false);
    }
  }

  async function handleConfirmDeleteComment() {
    if (!deletingComment || deletingCommentBusy) return;
    setDeletingCommentBusy(true);
    setDeleteCommentError("");
    try {
      await deleteCommunityComment(postId, deletingComment.commentId);
      setComments((current) =>
        current.filter((item) => item.commentId !== deletingComment.commentId),
      );
      setPageInfo((current) => ({
        page: current?.page ?? 1,
        totalItems: Math.max(0, (current?.totalItems ?? 1) - 1),
      }));
      onCommentCountChange(-1);
      if (editingCommentId === deletingComment.commentId) {
        cancelEditComment();
      }
      setDeletingComment(null);
    } catch (err) {
      setDeleteCommentError(getCommunityErrorMessage(err, t.deleteCommentError));
    } finally {
      setDeletingCommentBusy(false);
    }
  }

  const hasMoreComments = pageInfo ? comments.length < pageInfo.totalItems : false;

  return (
    <div className="border-t border-[#eeeeea] bg-[#fbfbf9] px-5 py-4">
      {loading && !loaded && <p className="text-sm text-[#777973]">{t.loadingComments}</p>}
      {error && (
        <p role="alert" className="mb-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {comments.length > 0 ? (
        <ul className="space-y-3">
          {comments.map((comment) => (
            <CommunityCommentItem
              key={comment.commentId}
              comment={comment}
              canManage={isOwnComment(comment)}
              isEditing={editingCommentId === comment.commentId}
              editDraft={editingCommentDraft}
              savingEdit={savingCommentEdit}
              maxCommentLength={MAX_COMMENT_LENGTH}
              onEditDraftChange={setEditingCommentDraft}
              onStartEdit={() => startEditComment(comment)}
              onCancelEdit={cancelEditComment}
              onSubmitEdit={(event) => void handleUpdateComment(event, comment)}
              onRequestDelete={() => {
                setDeleteCommentError("");
                setDeletingComment(comment);
              }}
            />
          ))}
        </ul>
      ) : !loading && !error ? (
        <p className="text-sm text-[#858680]">{t.noComments}</p>
      ) : null}

      {hasMoreComments && (
        <button
          type="button"
          onClick={() => void handleLoadMore()}
          disabled={loading}
          className="mt-3 text-sm font-medium text-[#39724b] hover:underline disabled:opacity-50"
        >
          {t.loadMoreComments}
        </button>
      )}

      <form onSubmit={(event) => void handleCommentSubmit(event)} className="mt-4 space-y-1.5">
        <div className="flex gap-2">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={MAX_COMMENT_LENGTH}
            placeholder={t.commentPlaceholder}
            className={fieldClassName}
            aria-label={t.commentPlaceholder}
          />
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            className="shrink-0 rounded-md bg-[#39724b] px-3 text-sm font-semibold text-white hover:bg-[#2f603e] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t.sendComment}
          </button>
        </div>
        <p className="text-right">
          <CommunityCharacterCounter
            currentLength={draft.length}
            maxLength={MAX_COMMENT_LENGTH}
            label={t.remainingChars}
          />
        </p>
      </form>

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
