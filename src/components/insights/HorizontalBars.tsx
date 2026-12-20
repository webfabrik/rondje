import Link from "next/link";

export interface BarRow {
  key: string;
  label: string;
  value: number;
  /** Tekst rechts naast de balk (standaard de waarde). */
  valueLabel?: string;
  href?: string;
  title?: string;
}

/**
 * Liggende staafjes: werkt op een smal scherm net zo goed als breed, en elke rij kan een link zijn
 * (bijvoorbeeld naar de activiteitenlijst met dat filter).
 */
export function HorizontalBars({ rows, label }: { rows: BarRow[]; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-1" aria-label={label}>
      {rows.map((r) => {
        const inner = (
          <>
            <span className="w-24 shrink-0 text-right text-xs text-zinc-500 tabular-nums sm:w-28">{r.label}</span>
            <span className="relative h-5 min-w-0 flex-1 rounded bg-zinc-100">
              <span
                className="absolute inset-y-0 left-0 rounded bg-brand-500 transition-colors group-hover:bg-brand-600"
                style={{ width: `${(r.value / max) * 100}%`, minWidth: r.value > 0 ? 3 : 0 }}
              />
            </span>
            <span className="w-9 shrink-0 text-right text-sm font-semibold tabular-nums">{r.valueLabel ?? r.value}</span>
          </>
        );
        return (
          <li key={r.key}>
            {r.href && r.value > 0 ? (
              <Link href={r.href} title={r.title} className="group -mx-2 flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-zinc-50">
                {inner}
              </Link>
            ) : (
              <div title={r.title} className="flex items-center gap-2 py-1">
                {inner}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
