"use client";

import type { CommunityPostImage } from "@/features/community/types";
import { ResolvedImage } from "@/shared/components/ResolvedImage";

type CommunityPostImageGridProps = {
  images: CommunityPostImage[] | null;
  onSelectImage: (images: CommunityPostImage[], initialIndex: number) => void;
};

export function CommunityPostImageGrid({
  images,
  onSelectImage,
}: CommunityPostImageGridProps) {
  const sortedImages = [...(images ?? [])]
    .filter((image) => Boolean(image.imageUrl))
    .sort((a, b) => a.displayOrder - b.displayOrder);

  if (sortedImages.length === 0) return null;

  return (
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
            onClick={() => onSelectImage(sortedImages, index)}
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
  );
}
