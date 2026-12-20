import { Flag, Repeat, Route, Star, Trophy } from "lucide-react";
import type { ActivityListItem } from "@/lib/api";

const BADGE = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset";

/** Labels in de lijst: favoriet, wedstrijd/evenement, vaker gedaan en opgeslagen route. */
export function ActivityBadges({ a }: { a: ActivityListItem }) {
  const repeats = a.repeat_count ?? 0;
  return (
    <>
      {a.favorite && (
        <span className={`${BADGE} bg-amber-50 text-amber-700 ring-amber-200`} title="Favoriet">
          <Star className="size-3 fill-current" aria-hidden="true" />
          <span className="sr-only">Favoriet</span>
        </span>
      )}
      {a.event_type === "race" && (
        <span className={`${BADGE} bg-brand-50 text-brand-700 ring-brand-200`}>
          <Trophy className="size-3" aria-hidden="true" /> Wedstrijd
        </span>
      )}
      {a.event_type === "event" && (
        <span className={`${BADGE} bg-violet-50 text-violet-700 ring-violet-200`}>
          <Flag className="size-3" aria-hidden="true" /> Evenement
        </span>
      )}
      {repeats > 1 && (
        <span className={`${BADGE} bg-emerald-50 text-emerald-700 ring-emerald-200`} title={`Dit rondje heb je ${repeats} keer gedaan`}>
          <Repeat className="size-3" aria-hidden="true" /> {repeats}×
        </span>
      )}
      {a.route_id && (
        <span className={`${BADGE} bg-zinc-100 text-zinc-600 ring-zinc-200`} title="Volgt een opgeslagen route">
          <Route className="size-3" aria-hidden="true" /> Route
        </span>
      )}
    </>
  );
}
