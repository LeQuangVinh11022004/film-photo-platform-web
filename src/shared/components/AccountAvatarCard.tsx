"use client";

import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { ImagePlus, Trash2 } from "lucide-react";
import {
  deleteMyAccountAvatar,
  getMyAccountProfile,
  uploadMyAccountAvatar,
} from "@/features/account/api";
import { useAuthStore } from "@/store/authStore";
import { resolveImageUrl } from "@/shared/utils/imageUrl";

type Props = {
  locale?: "en" | "vi";
  fallbackInitials: string;
};

function errorMessage(error: unknown, isVi: boolean) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    return data?.message ?? (isVi ? "Không thể cập nhật ảnh đại diện." : "Could not update avatar.");
  }
  if (error instanceof Error) return error.message;
  return isVi ? "Không thể cập nhật ảnh đại diện." : "Could not update avatar.";
}

export function AccountAvatarCard({ locale = "en", fallbackInitials }: Props) {
  const isVi = locale === "vi";
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarUrl = useAuthStore((state) => state.user?.avatarUrl ?? null);
  const updateUser = useAuthStore((state) => state.updateUser);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const resolvedAvatarUrl = avatarUrl ? resolveImageUrl(avatarUrl) : null;
  const showAvatar = Boolean(resolvedAvatarUrl && failedAvatarUrl !== resolvedAvatarUrl);

  useEffect(() => {
    let cancelled = false;
    getMyAccountProfile()
      .then((profile) => {
        if (!cancelled) {
          updateUser({ avatarUrl: profile.avatarUrl || null });
        }
      })
      .catch(() => {
        // Keep current session avatar if profile endpoint is temporarily unreachable
      });
    return () => {
      cancelled = true;
    };
  }, [updateUser]);

  async function handleFileChange(file: File | undefined) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError(isVi ? "Chọn ảnh JPG, PNG hoặc WebP." : "Please choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError(isVi ? "Ảnh không được vượt quá 10 MB." : "Image must be 10 MB or smaller.");
      return;
    }
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const updated = await uploadMyAccountAvatar(file);
      updateUser({ avatarUrl: updated.avatarUrl || null });
      setStatus(isVi ? "Đã cập nhật ảnh đại diện." : "Avatar updated.");
    } catch (err) {
      setError(errorMessage(err, isVi));
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleDelete() {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await deleteMyAccountAvatar();
      updateUser({ avatarUrl: null });
      setStatus(isVi ? "Đã xóa ảnh đại diện." : "Avatar removed.");
    } catch (err) {
      setError(errorMessage(err, isVi));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-5 flex flex-wrap items-center gap-4 rounded-lg border border-[#e8e8e2] bg-[#fafaf8] p-4">
      {showAvatar ? (
        <img
          src={resolvedAvatarUrl ?? undefined}
          alt={isVi ? "Ảnh đại diện" : "Account avatar"}
          onError={() => setFailedAvatarUrl(resolvedAvatarUrl)}
          className="h-14 w-14 shrink-0 rounded-full border border-[#d8d8d1] object-cover"
        />
      ) : (
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-slate-950 text-base font-semibold text-white">
          {fallbackInitials}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[#20221f]">
          {isVi ? "Ảnh đại diện tài khoản" : "Account avatar"}
        </p>
        <p className="mt-0.5 text-xs text-[#777973]">
          {isVi ? "Hỗ trợ JPG, PNG, WebP (tối đa 10 MB)." : "JPG, PNG, or WebP up to 10 MB."}
        </p>
        {error && <p role="alert" className="mt-1.5 text-xs text-[#a34d42]">{error}</p>}
        {status && <p role="status" className="mt-1.5 text-xs text-[#39724b]">{status}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(event) => void handleFileChange(event.target.files?.[0])}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#d8d8d1] bg-white px-3 text-xs font-semibold text-[#343630] hover:bg-[#f0f0ec] disabled:opacity-50"
        >
          <ImagePlus size={14} />
          {busy
            ? isVi
              ? "Đang tải…"
              : "Uploading…"
            : avatarUrl
              ? isVi
                ? "Đổi ảnh"
                : "Change avatar"
              : isVi
                ? "Tải ảnh lên"
                : "Upload avatar"}
        </button>
        {avatarUrl && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDelete()}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#e6c3bd] bg-white px-3 text-xs font-semibold text-[#a34d42] hover:bg-[#fbefed] disabled:opacity-50"
          >
            <Trash2 size={14} />
            {isVi ? "Xóa ảnh" : "Remove"}
          </button>
        )}
      </div>
    </div>
  );
}
