"use client";

import { useState } from "react";
import { Camera, FlaskConical } from "lucide-react";
import { resolveImageUrl } from "@/shared/utils/imageUrl";

export interface ResourceThumbnailProps {
  imageUrl?: string | null;
  name: string;
  kind?: "equipment" | "chemical";
}

export function ResourceThumbnail({
  imageUrl,
  name,
  kind = "equipment",
}: ResourceThumbnailProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (!imageUrl || failedUrl === imageUrl) {
    return (
      <div
        aria-hidden="true"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#e0e0da] bg-[#f5f5f1] text-[#858680]"
      >
        {kind === "chemical" ? (
          <FlaskConical size={16} />
        ) : (
          <Camera size={16} />
        )}
      </div>
    );
  }

  return (
    <img
      src={resolveImageUrl(imageUrl)}
      alt={name}
      onError={() => setFailedUrl(imageUrl)}
      className="h-10 w-10 shrink-0 rounded-md border border-[#e0e0da] object-cover"
    />
  );
}
