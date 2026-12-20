import Link from "next/link";

export type InsightsTab = "fitheid" | "cijfers" | "plekken";

const TABS: { id: InsightsTab; href: string; label: string }[] = [
  { id: "fitheid", href: "/inzichten", label: "Fitheid" },
  { id: "cijfers", href: "/inzichten/cijfers", label: "Cijfers" },
  { id: "plekken", href: "/inzichten/plekken", label: "Plekken" },
];

export const TAB_SUBTITLE: Record<InsightsTab, string> = {
  fitheid: "Hoe het met je gaat: deze week, vorm, records en mijlpalen",
  cijfers: "Wat je gedaan hebt: totalen, snelheid en tempo, per jaar",
  plekken: "Waar je geweest bent: kaart met al je routes en je vaste plekken",
};

/** Tabs bovenaan Inzichten. Gewone links, dus elke tab heeft een eigen URL. */
export function InsightsTabs({ active }: { active: InsightsTab }) {
  return (
    <nav aria-label="Inzichten" className="mb-5 -mt-2 flex gap-1 border-b border-zinc-200 md:-mt-4">
      {TABS.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          aria-current={t.id === active ? "page" : undefined}
          className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold transition ${
            t.id === active ? "border-brand-600 text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-800"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
