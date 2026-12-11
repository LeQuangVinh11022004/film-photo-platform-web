"use client";

type CommunityCharacterCounterProps = {
  currentLength: number;
  maxLength: number;
  label: string;
  className?: string;
};

export function CommunityCharacterCounter({
  currentLength,
  maxLength,
  label,
  className = "",
}: CommunityCharacterCounterProps) {
  const remaining = Math.max(0, maxLength - currentLength);
  const colorClass =
    remaining === 0
      ? "text-red-600"
      : remaining <= 100
        ? "text-amber-600"
        : "text-[#858680]";

  return (
    <span className={`text-xs tabular-nums ${colorClass} ${className}`.trim()}>
      {remaining} {label}
    </span>
  );
}
