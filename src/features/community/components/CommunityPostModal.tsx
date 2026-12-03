"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import axios from "axios";
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Send, Trash2, X } from "lucide-react";
import {
  createCommunityPost,
  updateCommunityPost,
  uploadCommunityPostImage,
} from "@/features/community/api";
import type { CommunityPost, CommunityPostWriteRequest } from "@/features/community/types";
import { ResolvedImage } from "@/shared/components/ResolvedImage";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";

type DraftImage = {
  key: string;
  imageUrl: string;
  caption: string;
};

type CommunityPostModalProps = {
  open: boolean;
  initialPost?: CommunityPost | null;
  onClose: () => void;
  onSaved: (post: CommunityPost, mode: "create" | "edit") => void;
};

const MAX_POST_IMAGES = 10;
const MAX_POST_CONTENT_LENGTH = 4000;
const fieldClassName =
  "w-full rounded-md border border-[#d8d8d1] bg-white px-3 py-2.5 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15";

function errorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { detail?: string; message?: string; title?: string } | undefined;
    return data?.message ?? data?.detail ?? data?.title ?? fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

function toInitialImages(post?: CommunityPost | null): DraftImage[] {
  if (!post?.images?.length) return [];
  return [...post.images]
    .filter((img): img is typeof img & { imageUrl: string } => Boolean(img.imageUrl))
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((img, index) => ({
      key: img.imageId || `${img.imageUrl}-${index}`,
      imageUrl: img.imageUrl,
      caption: img.caption ?? "",
    }));
}

function CommunityPostModalContent({
  initialPost,
  onClose,
  onSaved,
}: Omit<CommunityPostModalProps, "open">) {
  const { messages } = useProviderLanguage();
  const t = messages.community;
  const isEdit = Boolean(initialPost);

  const [title, setTitle] = useState(initialPost?.title ?? "");
  const [category, setCategory] = useState(initialPost?.category ?? "");
  const [content, setContent] = useState(initialPost?.content ?? "");
  const [images, setImages] = useState<DraftImage[]>(() => toInitialImages(initialPost));
  const [uploadingCount, setUploadingCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isBusy = submitting || uploadingCount > 0;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isBusy) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isBusy, onClose]);

  async function handleFilesSelected(files: FileList | null) {
    if (!files?.length) return;
    const remainingSlots = MAX_POST_IMAGES - (images.length + uploadingCount);
    if (remainingSlots <= 0) {
      setError(t.maxImagesError);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const selectedFiles = Array.from(files);
    const fileArray = selectedFiles.slice(0, remainingSlots);
    setError(selectedFiles.length > remainingSlots ? t.maxImagesError : "");
    setUploadingCount((count) => count + fileArray.length);

    try {
      for (const file of fileArray) {
        try {
          const uploaded = await uploadCommunityPostImage(file);
          if (uploaded.imageUrl) {
            setImages((current) => {
              if (current.length >= MAX_POST_IMAGES) return current;
              return [
                ...current,
                {
                  key: `${uploaded.imageUrl}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                  imageUrl: uploaded.imageUrl,
                  caption: "",
                },
              ];
            });
          }
        } catch (err) {
          setError(errorMessage(err, t.uploadError));
        } finally {
          setUploadingCount((count) => Math.max(0, count - 1));
        }
      }
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function updateCaption(key: string, caption: string) {
    setImages((current) => current.map((item) => (item.key === key ? { ...item, caption } : item)));
  }

  function moveImage(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= images.length) return;
    setImages((current) => {
      const next = [...current];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  }

  function removeImage(key: string) {
    setImages((current) => current.filter((item) => item.key !== key));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    if (!trimmedTitle || !trimmedContent || isBusy) return;

    setError("");
    setSubmitting(true);

    const payload: CommunityPostWriteRequest = {
      title: trimmedTitle,
      content: trimmedContent,
      category: category.trim() || null,
      images: images.slice(0, MAX_POST_IMAGES).map((item, index) => ({
        imageUrl: item.imageUrl,
        caption: item.caption.trim(),
        displayOrder: index,
      })),
    };

    try {
      const saved = isEdit && initialPost
        ? await updateCommunityPost(initialPost.postId, payload)
        : await createCommunityPost(payload);
      onSaved(saved, isEdit ? "edit" : "create");
      onClose();
    } catch (err) {
      setError(errorMessage(err, isEdit ? t.updateError : t.publishError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/45 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isBusy) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="community-post-modal-title"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#e0e0da] bg-white shadow-xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-4 border-b border-[#eeeeea] px-5 py-4">
          <h2 id="community-post-modal-title" className="text-base font-semibold text-[#292b27]">
            {isEdit ? t.editTitle : t.createTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label={t.closeModal}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#777973] transition-colors hover:bg-[#f0f0ec] disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </header>

        <form onSubmit={(event) => void handleSubmit(event)} className="flex min-h-0 flex-1 flex-col">
          <div className="space-y-4 overflow-y-auto px-5 py-4">
            {error && (
              <p role="alert" className="rounded-md bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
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

            <label className="block text-sm font-medium text-[#555750]">
              <span className="flex items-center justify-between gap-2">
                <span>{t.contentLabel}</span>
                <span
                  className={`text-xs font-normal tabular-nums ${
                    MAX_POST_CONTENT_LENGTH - content.length === 0
                      ? "text-red-600"
                      : MAX_POST_CONTENT_LENGTH - content.length <= 200
                        ? "text-amber-600"
                        : "text-[#858680]"
                  }`}
                >
                  {Math.max(0, MAX_POST_CONTENT_LENGTH - content.length)} {t.remainingChars}
                </span>
              </span>
              <textarea
                value={content}
                onChange={(event) => setContent(event.target.value)}
                maxLength={MAX_POST_CONTENT_LENGTH}
                placeholder={t.contentPlaceholder}
                rows={5}
                className={`${fieldClassName} mt-1.5 resize-y`}
                required
              />
            </label>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-medium text-[#555750]">
                    {t.imagesLabel} ({images.length}/{MAX_POST_IMAGES})
                  </span>
                  <p className="text-xs text-[#858680]">{t.imageHint}</p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(event) => void handleFilesSelected(event.target.files)}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={submitting || images.length + uploadingCount >= MAX_POST_IMAGES}
                  className="inline-flex items-center gap-2 rounded-md border border-[#d8d8d1] bg-white px-3 py-2 text-xs font-semibold text-[#343630] transition-colors hover:bg-[#f5f5f1] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {uploadingCount > 0 ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}
                  {uploadingCount > 0 ? t.uploadingImages : t.uploadImages}
                </button>
              </div>

              {images.length > 0 && (
                <ul className="mt-3 space-y-2.5">
                  {images.map((item, index) => (
                    <li
                      key={item.key}
                      className="flex flex-col gap-3 rounded-lg border border-[#e2e4dd] bg-[#fafaf8] p-3 sm:flex-row sm:items-center"
                    >
                      <ResolvedImage
                        src={item.imageUrl}
                        alt={item.caption}
                        className="h-16 w-24 shrink-0 rounded-md bg-[#eeeeea] object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <input
                          value={item.caption}
                          onChange={(event) => updateCaption(item.key, event.target.value)}
                          maxLength={500}
                          placeholder={t.captionPlaceholder}
                          aria-label={t.captionPlaceholder}
                          className="w-full rounded-md border border-[#d8d8d1] bg-white px-2.5 py-1.5 text-sm text-[#343630] outline-none focus:border-[#39724b] focus:ring-2 focus:ring-[#39724b]/15"
                        />
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveImage(index, -1)}
                          disabled={index === 0 || submitting}
                          aria-label={t.moveImageUp}
                          title={t.moveImageUp}
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#d8d8d1] bg-white text-[#555750] hover:bg-[#f0f0ec] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(index, 1)}
                          disabled={index === images.length - 1 || submitting}
                          aria-label={t.moveImageDown}
                          title={t.moveImageDown}
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#d8d8d1] bg-white text-[#555750] hover:bg-[#f0f0ec] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <ArrowDown size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeImage(item.key)}
                          disabled={submitting}
                          aria-label={t.removeImage}
                          title={t.removeImage}
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#e6c3bd] bg-white text-[#a34d42] hover:bg-[#fbefed] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <footer className="flex items-center justify-end gap-2 border-t border-[#eeeeea] bg-[#fbfbf9] px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isBusy}
              className="rounded-md border border-[#d8d8d1] bg-white px-4 py-2 text-sm font-semibold text-[#454741] transition-colors hover:bg-[#f5f5f1] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={isBusy || !title.trim() || !content.trim()}
              className="inline-flex items-center gap-2 rounded-md bg-[#39724b] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#2f603e] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              {submitting
                ? isEdit
                  ? t.saving
                  : t.publishing
                : isEdit
                  ? t.saveChanges
                  : t.publish}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

export function CommunityPostModal({ open, initialPost, onClose, onSaved }: CommunityPostModalProps) {
  if (!open) return null;

  return (
    <CommunityPostModalContent
      key={initialPost?.postId ?? "new"}
      initialPost={initialPost}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
