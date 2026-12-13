"use client";

export interface ProviderSpaceSummaryCardsProps {
  ariaLabel: string;
  pluralLabel: string;
  totalItems: number;
  activeCount: number;
  totalCapacity: number;
  statusFilter: string;
}

export function ProviderSpaceSummaryCards({
  ariaLabel,
  pluralLabel,
  totalItems,
  activeCount,
  totalCapacity,
  statusFilter,
}: ProviderSpaceSummaryCardsProps) {
  const metrics = [
    {
      label: `Total ${pluralLabel}`,
      value: String(totalItems),
      helper: statusFilter
        ? `Matching ${statusFilter.toLowerCase()} filter`
        : `All ${pluralLabel} in your catalogue`,
    },
    {
      label: `Active ${pluralLabel}`,
      value: String(activeCount),
      helper: "Currently available for booking",
    },
    {
      label: "Capacity on this page",
      value: String(totalCapacity),
      helper: `Maximum people across listed ${pluralLabel}`,
    },
  ];

  return (
    <section aria-label={ariaLabel} className="mt-3 grid gap-3 sm:grid-cols-3">
      {metrics.map((metric) => (
        <article
          key={metric.label}
          className="rounded-lg border border-[#e0e0da] bg-white p-4"
        >
          <p className="text-sm text-[#686a64]">{metric.label}</p>
          <p className="mt-2 text-2xl font-semibold text-[#20221f]">
            {metric.value}
          </p>
          <p className="mt-1 text-xs text-[#858680]">{metric.helper}</p>
        </article>
      ))}
    </section>
  );
}
