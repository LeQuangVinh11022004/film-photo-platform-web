"use client";

import { ResolvedImage } from "@/shared/components/ResolvedImage";

type CommunityAuthorAvatarProps = {
  avatarUrl?: string | null;
  name: string;
  size?: "sm" | "md";
};

export function CommunityAuthorAvatar({
  avatarUrl,
  name,
  size = "md",
}: CommunityAuthorAvatarProps) {
  const sizeClass = size === "sm" ? "h-8 w-8 text-xs" : "h-10 w-10 text-sm";

  if (avatarUrl) {
    return (
      <ResolvedImage
        src={avatarUrl}
        alt={name}
        className={`${sizeClass} shrink-0 rounded-full border border-[#e2e4dd] object-cover`}
      />
    );
  }

  return (
    <span
      className={`flex ${sizeClass} shrink-0 items-center justify-center rounded-full bg-[#e5f0e8] font-semibold text-[#39724b]`}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
