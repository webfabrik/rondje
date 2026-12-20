"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { searchActivities, type ActivityListItem } from "@/lib/api";
import { highlightsFor } from "@/lib/insights-api";
import { groupHighlights, highlightChips, type HighlightChip } from "@/lib/insights";
import { distanceUnit, distanceValue, type Units } from "@/lib/format";
import { PAGE_SIZE, monthKey, monthName, type MonthRow } from "@/lib/activity-filter";
import { ActivityCard } from "@/components/activity/ActivityCard";


type Chips = Record<string, HighlightChip[]>;

/**
 * De lijst zelf: per maand een kopje met maandtotalen, en automatisch verder laden als je bij de
 * onderkant komt (oneindig scrollen). Na een sprong naar een maand kun je bovenaan nieuwere laden.
 * Laadt direct uit Supabase in de browser, dus geen Vercel-functie per pagina.
 */
export function ActivityFeed({
  initial,
  initialChips,
  filter,
  months,
  units,
  hasNewer: initialHasNewer,
}: {
  initial: ActivityListItem[];
  initialChips: Chips;
  filter: Record<string, string | number | boolean>;
  months: MonthRow[];
  units: Units;
  hasNewer: boolean;
}) {
  const [items, setItems] = useState(initial);
  const [chips, setChips] = useState(initialChips);
  const [hasOlder, setHasOlder] = useState(initial.length >= PAGE_SIZE);
  const [hasNewer, setHasNewer] = useState(initialHasNewer);
  const [busy, setBusy] = useState<"older" | "newer" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const totals = new Map(months.map((m) => [m.month.slice(0, 7), m]));

  const load = useCallback(
    async (dir: "older" | "newer") => {
      if (busy || !items.length) return;
      setBusy(dir);
      setError(null);
      try {
        const db = createClient();
        const rows =
          dir === "older"
            ? await searchActivities(db, filter, { before: items[items.length - 1].start_time, limit: PAGE_SIZE })
            : await searchActivities(db, filter, { after: items[0].start_time, limit: PAGE_SIZE });
        const hs = groupHighlights(await highlightsFor(db, rows.map((r) => r.id)).catch(() => []));
        setChips((c) => ({ ...c, ...Object.fromEntries(rows.map((r) => [r.id, highlightChips(hs.get(r.id) ?? [], units)])) }));
        setItems((cur) => {
          const seen = new Set(cur.map((a) => a.id));
          const fresh = rows.filter((r) => !seen.has(r.id));
          return dir === "older" ? [...cur, ...fresh] : [...fresh, ...cur];
        });
        if (dir === "older") setHasOlder(rows.length >= PAGE_SIZE);
        else setHasNewer(rows.length >= PAGE_SIZE);
      } catch {
        setError("Laden lukte niet. Probeer het nog eens.");
      } finally {
        setBusy(null);
      }
    },
    [busy, items, filter, units],
  );

  // Oneindig scrollen: laad de volgende pagina ruim voordat je de onderkant bereikt.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasOlder || error) return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && load("older"), { rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasOlder, load, error]);

  // Groeperen per maand (Nederlandse tijd).
  const groups: { key: string; items: ActivityListItem[] }[] = [];
  for (const a of items) {
    const key = monthKey(a.start_time);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.items.push(a);
    else groups.push({ key, items: [a] });
  }

  return (
    <div className="flex flex-col gap-4" data-testid="activity-feed">
      {hasNewer && (
        <button type="button" className="btn btn-secondary self-center" onClick={() => load("newer")} disabled={busy !== null}>
          <ArrowUp className="size-4" aria-hidden="true" />
          {busy === "newer" ? "Laden…" : "Nieuwere activiteiten laden"}
        </button>
      )}
      {groups.map((g) => {
        const t = totals.get(g.key);
        return (
          <section key={g.key} id={`maand-${g.key}`} aria-labelledby={`maand-${g.key}-titel`} className="flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between gap-3 px-1">
              <h2 id={`maand-${g.key}-titel`} className="font-semibold first-letter:uppercase">
                {monthName(g.key, true)}
              </h2>
              {t && (
                <span className="text-xs text-zinc-500 tabular-nums">
                  {t.activities} {t.activities === 1 ? "activiteit" : "activiteiten"}
                  {t.distance_m > 0 && ` · ${distanceValue(t.distance_m, units, 0)} ${distanceUnit(units)}`}
                </span>
              )}
            </div>
            <ul className="flex flex-col gap-2.5">
              {g.items.map((a) => (
                <li key={a.id}>
                  <ActivityCard a={a} units={units} chips={chips[a.id] ?? []} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <div ref={sentinel} aria-hidden="true" />
      {error && (
        <p className="text-center text-sm text-red-700">
          {error}{" "}
          <button type="button" className="font-semibold underline" onClick={() => load("older")}>
            Opnieuw
          </button>
        </p>
      )}
      {hasOlder && !error && (
        <button type="button" className="btn btn-ghost self-center" onClick={() => load("older")} disabled={busy !== null}>
          {busy === "older" ? "Laden…" : "Meer laden"}
        </button>
      )}
      {!hasOlder && items.length > PAGE_SIZE / 2 && <p className="text-center text-sm text-zinc-400">Geen oudere activiteiten.</p>}
    </div>
  );
}
