"use client";

export interface ChemicalSummaryCardsProps {
  totalItems: number;
  lowStockCount: number;
  darkroomsCount: number;
}

export function ChemicalSummaryCards({
  totalItems,
  lowStockCount,
  darkroomsCount,
}: ChemicalSummaryCardsProps) {
  const metrics = [
    {
      label: "Total chemicals",
      value: String(totalItems),
      helper: "Consumables across your darkrooms",
    },
    {
      label: "Low-stock alerts",
      value: String(lowStockCount),
      helper: "Stock at or below minimum threshold",
    },
    {
      label: "Darkrooms available",
      value: String(darkroomsCount),
      helper: "Darkroom spaces in your catalogue",
    },
  ];

  return (
    <section
      aria-label="Chemicals summary"
      className="grid gap-3 sm:grid-cols-3"
    >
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
