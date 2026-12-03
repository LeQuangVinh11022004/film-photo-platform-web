"use client";

import { useEffect, useState, type MouseEvent, type WheelEvent } from "react";
import { ChevronLeft, ChevronRight, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import type { CommunityPostImage } from "@/features/community/types";
import { ResolvedImage } from "@/shared/components/ResolvedImage";
import { useProviderLanguage } from "@/shared/providers/ProviderLanguageProvider";

type CommunityImageLightboxProps = {
  images: CommunityPostImage[];
  initialIndex: number;
  onClose: () => void;
};

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.5;

export function CommunityImageLightbox({
  images,
  initialIndex,
  onClose,
}: CommunityImageLightboxProps) {
  const { messages } = useProviderLanguage();
  const t = messages.community;

  const [currentIndex, setCurrentIndex] = useState(() =>
    Math.min(Math.max(0, initialIndex), Math.max(0, images.length - 1)),
  );
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const currentImage = images[currentIndex];
  const hasMultiple = images.length > 1;

  function resetView() {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setDragging(false);
  }

  function goToIndex(nextIndex: number) {
    if (!images.length) return;
    const wrapped = (nextIndex + images.length) % images.length;
    setCurrentIndex(wrapped);
    resetView();
  }

  function adjustZoom(delta: number) {
    setZoom((prev) => {
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number((prev + delta).toFixed(2))));
      if (next === 1) {
        setOffset({ x: 0, y: 0 });
      }
      return next;
    });
  }

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      } else if (event.key === "ArrowLeft" && hasMultiple) {
        setCurrentIndex((prev) => (prev - 1 + images.length) % images.length);
        setZoom(1);
        setOffset({ x: 0, y: 0 });
      } else if (event.key === "ArrowRight" && hasMultiple) {
        setCurrentIndex((prev) => (prev + 1) % images.length);
        setZoom(1);
        setOffset({ x: 0, y: 0 });
      } else if (event.key === "+" || event.key === "=") {
        setZoom((prev) => Math.min(MAX_ZOOM, Number((prev + ZOOM_STEP).toFixed(2))));
      } else if (event.key === "-") {
        setZoom((prev) => {
          const next = Math.max(MIN_ZOOM, Number((prev - ZOOM_STEP).toFixed(2)));
          if (next === 1) setOffset({ x: 0, y: 0 });
          return next;
        });
      } else if (event.key === "0") {
        setZoom(1);
        setOffset({ x: 0, y: 0 });
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hasMultiple, images.length, onClose]);

  function handleWheel(event: WheelEvent<HTMLDivElement>) {
    event.preventDefault();
    adjustZoom(event.deltaY < 0 ? 0.25 : -0.25);
  }

  function handleMouseDown(event: MouseEvent<HTMLDivElement>) {
    if (zoom <= 1) return;
    event.preventDefault();
    setDragging(true);
    setDragStart({ x: event.clientX - offset.x, y: event.clientY - offset.y });
  }

  function handleMouseMove(event: MouseEvent<HTMLDivElement>) {
    if (!dragging || zoom <= 1) return;
    setOffset({
      x: event.clientX - dragStart.x,
      y: event.clientY - dragStart.y,
    });
  }

  function handleMouseUp() {
    setDragging(false);
  }

  function handleDoubleClick() {
    if (zoom > 1) {
      resetView();
    } else {
      setZoom(2);
    }
  }

  if (!currentImage?.imageUrl) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={currentImage.caption || t.imagesLabel}
      className="fixed inset-0 z-60 flex flex-col bg-black/90 text-white backdrop-blur-xs select-none"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <header className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="text-sm font-medium text-white/85">
          {currentIndex + 1} / {images.length}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => adjustZoom(-ZOOM_STEP)}
            disabled={zoom <= MIN_ZOOM}
            aria-label={t.zoomOut}
            title={t.zoomOut}
            className="flex h-9 w-9 items-center justify-center rounded-md bg-white/10 text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ZoomOut size={18} />
          </button>
          <span className="min-w-12 text-center text-xs font-semibold tabular-nums text-white/90">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => adjustZoom(ZOOM_STEP)}
            disabled={zoom >= MAX_ZOOM}
            aria-label={t.zoomIn}
            title={t.zoomIn}
            className="flex h-9 w-9 items-center justify-center rounded-md bg-white/10 text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ZoomIn size={18} />
          </button>
          <button
            type="button"
            onClick={resetView}
            disabled={zoom === 1 && offset.x === 0 && offset.y === 0}
            aria-label={t.resetZoom}
            title={t.resetZoom}
            className="flex h-9 w-9 items-center justify-center rounded-md bg-white/10 text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw size={16} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeModal}
            title={t.closeModal}
            className="ml-2 flex h-9 w-9 items-center justify-center rounded-md bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <X size={18} />
          </button>
        </div>
      </header>

      <div
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-4 sm:px-14"
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        {hasMultiple && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              goToIndex(currentIndex - 1);
            }}
            aria-label={t.previousImage}
            title={t.previousImage}
            className="absolute left-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white transition-colors hover:bg-black/80 sm:left-5"
          >
            <ChevronLeft size={24} />
          </button>
        )}

        <div
          onDoubleClick={handleDoubleClick}
          className={`flex max-h-full max-w-full items-center justify-center ${
            zoom > 1 ? (dragging ? "cursor-grabbing" : "cursor-grab") : "cursor-zoom-in"
          }`}
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
            transition: dragging ? "none" : "transform 150ms ease-out",
          }}
        >
          <ResolvedImage
            src={currentImage.imageUrl}
            alt={currentImage.caption ?? ""}
            draggable={false}
            className="max-h-[76vh] max-w-[90vw] rounded-md object-contain shadow-2xl"
          />
        </div>

        {hasMultiple && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              goToIndex(currentIndex + 1);
            }}
            aria-label={t.nextImage}
            title={t.nextImage}
            className="absolute right-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white transition-colors hover:bg-black/80 sm:right-5"
          >
            <ChevronRight size={24} />
          </button>
        )}
      </div>

      <footer className="space-y-3 px-4 pt-2 pb-4 sm:px-6">
        {currentImage.caption && (
          <p className="mx-auto max-w-2xl text-center text-sm text-white/90">{currentImage.caption}</p>
        )}
        {hasMultiple && (
          <div className="flex items-center justify-center gap-2 overflow-x-auto py-1">
            {images.map((image, index) => (
              <button
                key={image.imageId || `${image.imageUrl}-${index}`}
                type="button"
                onClick={() => goToIndex(index)}
                className={`h-12 w-12 shrink-0 overflow-hidden rounded-md border-2 transition-all ${
                  index === currentIndex
                    ? "border-white opacity-100"
                    : "border-transparent opacity-55 hover:opacity-85"
                }`}
              >
                <ResolvedImage
                  src={image.imageUrl}
                  alt={image.caption ?? ""}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </footer>
    </div>
  );
}
