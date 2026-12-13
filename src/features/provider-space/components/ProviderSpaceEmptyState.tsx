"use client";

export interface ProviderSpaceEmptyStateProps {
  variant: "loading" | "error" | "empty";
  initials: string;
  singularLabel: string;
  pluralLabel: string;
  addButtonLabel: string;
  onRetry?: () => void;
  onAdd?: () => void;
}

export function ProviderSpaceEmptyState({
  variant,
  initials,
  singularLabel,
  pluralLabel,
  addButtonLabel,
  onRetry,
  onAdd,
}: ProviderSpaceEmptyStateProps) {
  if (variant === "loading") {
    return (
      <section className="mt-4 rounded-lg border border-[#e0e0da] bg-white px-5 py-16 text-center text-sm text-[#777973]">
        Loading {pluralLabel}…
      </section>
    );
  }

  if (variant === "error") {
    return (
      <section className="mt-4 rounded-lg border border-[#e0e0da] bg-white px-5 py-12 text-center">
        <h2 className="text-base font-semibold text-[#20221f]">
          Could not load {pluralLabel}
        </h2>
        <p className="mt-2 text-sm text-[#777973]">
          Check your connection and provider access, then try again.
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 h-9 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white hover:bg-[#2f603e]"
          >
            Try again
          </button>
        )}
      </section>
    );
  }

  return (
    <section className="mt-4 overflow-hidden rounded-lg border border-[#e0e0da] bg-white">
      <div className="flex min-h-80 flex-col items-center justify-center px-6 py-12 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#e9eee7] text-lg font-semibold text-[#45644a]">
          {initials}
        </div>
        <h2 className="mt-5 text-lg font-semibold text-[#20221f]">
          No {pluralLabel} yet
        </h2>
        <p className="mt-2 max-w-md text-sm leading-6 text-[#777973]">
          Add your first {singularLabel} to make it available for customers to
          reserve.
        </p>
        {onAdd && (
          <button
            type="button"
            onClick={onAdd}
            className="mt-5 h-9 rounded-md bg-[#39724b] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#2f603e]"
          >
            {addButtonLabel}
          </button>
        )}
      </div>
    </section>
  );
}
