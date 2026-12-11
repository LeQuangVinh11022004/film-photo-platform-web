"use client";

import { useEffect, useRef, useState } from "react";

type ExpandableTextProps = {
  content: string;
  clampLines: 2 | 3;
  seeMoreLabel: string;
  showLessLabel: string;
  containerClassName?: string;
  textClassName?: string;
  buttonClassName?: string;
};

export function ExpandableText({
  content,
  clampLines,
  seeMoreLabel,
  showLessLabel,
  containerClassName = "mt-2",
  textClassName = "text-sm leading-6 text-[#555750]",
  buttonClassName = "mt-1 text-sm font-semibold text-[#39724b] hover:underline",
}: ExpandableTextProps) {
  const paragraphRef = useRef<HTMLParagraphElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [isTruncated, setIsTruncated] = useState(false);
  const clampClass = clampLines === 2 ? "line-clamp-2" : "line-clamp-3";

  useEffect(() => {
    const el = paragraphRef.current;
    if (!el || expanded) return;

    const checkOverflow = () => {
      setIsTruncated(el.scrollHeight > el.clientHeight + 1);
    };

    checkOverflow();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(checkOverflow);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", checkOverflow);
    return () => window.removeEventListener("resize", checkOverflow);
  }, [content, expanded]);

  return (
    <div className={containerClassName}>
      <p
        ref={paragraphRef}
        className={`whitespace-pre-wrap ${textClassName} ${expanded ? "" : clampClass}`}
      >
        {content}
      </p>
      {!expanded && isTruncated && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className={buttonClassName}
        >
          {seeMoreLabel}
        </button>
      )}
      {expanded && (
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className={buttonClassName}
        >
          {showLessLabel}
        </button>
      )}
    </div>
  );
}
