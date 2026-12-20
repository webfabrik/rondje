import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { filterHref, monthName, type ActivityFilter, type TimelineYear } from "@/lib/activity-filter";

/**
 * Tijdlijn: per jaar de twaalf maanden, met het aantal activiteiten. Een maand aanklikken springt
 * naar die maand (?tot=jjjj-mm); daarna scroll je verder terug in de tijd of laad je nieuwere.
 * Desktop: vaste kolom rechts. Mobiel: uitklapbaar boven de lijst.
 */
export function Timeline({
  years,
  filter,
  active,
  variant,
}: {
  years: TimelineYear[];
  filter: ActivityFilter;
  active?: string;
  variant: "mobile" | "desktop";
}) {
  if (!years.length) return null;
  const openYear = active ? Number(active.slice(0, 4)) : years[0].year;
  if (variant === "mobile") {
    return (
      <details className="card group lg:hidden">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold">
          <CalendarDays className="size-4 text-zinc-500" aria-hidden="true" />
          Spring naar maand
          {active && <span className="font-normal text-zinc-500">· {monthName(active, true)}</span>}
        </summary>
        <div className="border-t border-zinc-100 px-3 pt-2 pb-3">
          <Years years={years} filter={filter} active={active} openYear={openYear} label="Tijdlijn (mobiel)" />
        </div>
      </details>
    );
  }
  return (
    <aside className="sticky top-6 hidden max-h-[calc(100vh-3rem)] overflow-y-auto lg:block">
      <h2 className="stat-label mb-2 px-1">Tijdlijn</h2>
      <Years years={years} filter={filter} active={active} openYear={openYear} label="Tijdlijn" />
    </aside>
  );
}

function Years({
  years,
  filter,
  active,
  openYear,
  label,
}: {
  years: TimelineYear[];
  filter: ActivityFilter;
  active?: string;
  openYear: number;
  label: string;
}) {
  return (
    <nav aria-label={label} className="flex flex-col gap-1">
      {active && (
        <Link href={filterHref(filter)} className="rounded-lg px-2 py-1 text-sm font-semibold text-brand-700 hover:bg-brand-50">
          ↑ Naar nieuwste
        </Link>
      )}
      {years.map((y) => (
        <details key={y.year} open={y.year === openYear} className="group/year">
          <summary className="flex cursor-pointer list-none items-baseline justify-between rounded-lg px-2 py-1 hover:bg-zinc-100">
            <span className="font-semibold tabular-nums">{y.year}</span>
            <span className="text-xs text-zinc-500 tabular-nums">{y.activities}</span>
          </summary>
          <ul className="grid grid-cols-4 gap-1 px-1 pt-1 pb-2 lg:grid-cols-3">
            {y.months.map((m) => {
              const label = `${monthName(m.key, true)}: ${m.activities} ${m.activities === 1 ? "activiteit" : "activiteiten"}`;
              return (
                <li key={m.key}>
                  {m.activities ? (
                    <Link
                      href={filterHref(filter, m.key)}
                      aria-label={label}
                      aria-current={m.key === active ? "true" : undefined}
                      className={`flex flex-col items-center rounded-lg py-1 text-xs leading-tight ${
                        m.key === active ? "bg-zinc-900 text-white" : "bg-zinc-50 text-zinc-800 hover:bg-zinc-100"
                      }`}
                    >
                      <span className="font-medium">{monthName(m.key)}</span>
                      <span className={`tabular-nums ${m.key === active ? "text-zinc-300" : "text-zinc-500"}`}>{m.activities}</span>
                    </Link>
                  ) : (
                    <span className="flex flex-col items-center rounded-lg py-1 text-xs leading-tight text-zinc-300" aria-label={label}>
                      <span>{monthName(m.key)}</span>
                      <span>·</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      ))}
    </nav>
  );
}
