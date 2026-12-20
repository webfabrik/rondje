import Link from "next/link";
import type { ActivityListItem } from "@/lib/api";
import { SPORT_LABEL, durationShort, elevation, km, paceOrSpeed, relativeDay, timeOfDay, type Units } from "@/lib/format";
import type { HighlightChip } from "@/lib/insights";
import { SportIcon } from "@/components/ui/SportIcon";
import { HighlightChips } from "@/components/insights/HighlightChips";
import { RoutePreview } from "./RoutePreview";
import { ActivityBadges } from "./ActivityBadges";

const LINE: Record<string, string> = {
  run: "text-brand-500",
  ride: "text-sky-600",
  walk: "text-emerald-600",
  hike: "text-lime-700",
};

/**
 * Eén activiteit in de lijst: routelijntje, naam, highlights en kerncijfers.
 * De cijfers staan altijd in dezelfde vier kolommen (afstand, tijd, tempo/snelheid, stijging), met een streepje
 * waar een waarde ontbreekt. Zo staan ze in elke rij precies onder elkaar. Op smalle schermen en tablets staan
 * ze onder de naam over de volle breedte; vanaf lg naast de naam met vaste kolombreedtes.
 */
export function ActivityCard({ a, units, chips = [] }: { a: ActivityListItem; units: Units; chips?: HighlightChip[] }) {
  const time = a.moving_time_s ?? a.elapsed_time_s;
  const hasDistance = (a.distance_m ?? 0) > 0;
  const hasElevation = a.elevation_gain_m != null && a.elevation_gain_m > 0;
  return (
    <Link
      href={`/activiteit/${a.id}`}
      className="card card-hover grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-3 p-3 sm:gap-x-4 sm:p-4 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-x-6"
    >
      {a.route_preview ? (
        <span className="relative shrink-0">
          <RoutePreview
            preview={a.route_preview}
            className={`size-12 rounded-xl bg-zinc-50 ring-1 ring-zinc-200/70 ring-inset sm:size-14 ${LINE[a.sport] ?? "text-violet-600"}`}
          />
          <span className="absolute -right-1.5 -bottom-1.5">
            <SportIcon sport={a.sport} size="xs" />
          </span>
        </span>
      ) : (
        <span className="grid size-12 shrink-0 place-items-center sm:size-14">
          <SportIcon sport={a.sport} />
        </span>
      )}
      <div className="flex min-w-0 flex-col gap-1">
        <div>
          <div className="truncate font-semibold">{a.name ?? SPORT_LABEL[a.sport]}</div>
          <div className="truncate text-xs text-zinc-500">
            {relativeDay(a.start_time)} om {timeOfDay(a.start_time)} · {SPORT_LABEL[a.sport]}
          </div>
        </div>
        {(chips.length > 0 || a.favorite || a.event_type || (a.repeat_count ?? 0) > 1 || a.route_id) && (
          <div className="flex flex-wrap gap-1.5">
            <ActivityBadges a={a} />
            <HighlightChips chips={chips} />
          </div>
        )}
      </div>
      <dl
        data-testid="activity-stats"
        className="col-span-2 grid grid-cols-4 gap-x-2 border-t border-zinc-100 pt-3 lg:col-span-1 lg:grid-cols-[5.5rem_4.75rem_5.5rem_4rem] lg:gap-x-4 lg:border-0 lg:pt-0"
      >
        <Stat label="Afstand" value={hasDistance ? km(a.distance_m, units) : null} />
        <Stat label="Tijd" value={time ? durationShort(time) : null} />
        <Stat
          label={a.sport === "ride" ? "Snelheid" : "Tempo"}
          value={hasDistance && time ? paceOrSpeed(a.sport, a.distance_m, time, units) : null}
        />
        <Stat label="Stijging" value={hasElevation ? elevation(a.elevation_gain_m, units) : null} />
      </dl>
    </Link>
  );
}

/** "75,16 km" → getal groot, eenheid klein en grijs. Tijden ("2u 39m") blijven één geheel. */
function splitUnit(value: string): [string, string | null] {
  const m = value.match(/^([\d.,:]+)\s?(km\/u|km|mi|mph|m|ft|\/km|\/mi)$/);
  return m ? [m[1], m[2]] : [value, null];
}

function Stat({ label, value }: { label: string; value: string | null }) {
  const [num, unit] = value ? splitUnit(value) : ["–", null];
  return (
    <div className="min-w-0">
      <dt className="truncate text-[11px] font-medium text-zinc-500">{label}</dt>
      <dd className={`text-[15px] leading-tight font-semibold whitespace-nowrap tabular-nums ${value ? "" : "text-zinc-300"}`}>
        {num}
        {unit && <span className="ml-0.5 text-xs font-medium text-zinc-500">{unit}</span>}
      </dd>
    </div>
  );
}
