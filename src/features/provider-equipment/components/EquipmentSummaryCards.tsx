"use client";

export interface EquipmentSummaryCardsProps {
  totalItems: number;
  activeOnPage: number;
  goodConditionOnPage: number;
}

export function EquipmentSummaryCards({
  totalItems,
  activeOnPage,
  goodConditionOnPage,
}: EquipmentSummaryCardsProps) {
  const metrics = [
    {
      label: "Total equipment",
      value: String(totalItems),
      helper: "Serialized units across your spaces",
    },
    {
      label: "Active on this page",
      value: String(activeOnPage),
      helper: "Available for booking & packages",
    },
    {
      label: "Good condition on page",
      value: String(goodConditionOnPage),
      helper: "Units in GOOD condition",
    },
  ];

  return (
    <section
      aria-label="Equipment summary"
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
