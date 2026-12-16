import Link from "next/link";
import type { ActivityListItem } from "@/lib/api";
import { SPORT_LABEL, durationShort, elevation, km, paceOrSpeed, relativeDay, timeOfDay, type Units } from "@/lib/format";
import type { HighlightChip } from "@/lib/insights";
import { SportIcon } from "@/components/ui/SportIcon";
import { HighlightChips } from "@/components/insights/HighlightChips";
import { RoutePreview } from "./RoutePreview";

const LINE: Record<string, string> = {
  run: "text-brand-500",
  ride: "text-sky-600",
  walk: "text-emerald-600",
  hike: "text-lime-700",
};

/** Eén activiteit in de lijst: routelijntje, naam, highlights en kerncijfers. */
export function ActivityCard({ a, units, chips = [] }: { a: ActivityListItem; units: Units; chips?: HighlightChip[] }) {
  const time = a.moving_time_s ?? a.elapsed_time_s;
  const hasDistance = (a.distance_m ?? 0) > 0;
  return (
    <Link href={`/activiteit/${a.id}`} className="card card-hover flex items-center gap-3 p-3 sm:gap-4 sm:p-4">
      {a.route_preview ? (
        <span className="relative shrink-0">
          <RoutePreview
            preview={a.route_preview}
            className={`size-14 rounded-xl bg-zinc-50 ring-1 ring-zinc-200/70 ring-inset sm:size-16 ${LINE[a.sport] ?? "text-violet-600"}`}
          />
          <span className="absolute -right-1.5 -bottom-1.5">
            <SportIcon sport={a.sport} size="xs" />
          </span>
        </span>
      ) : (
        <span className="grid size-14 shrink-0 place-items-center sm:size-16">
          <SportIcon sport={a.sport} />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div>
          <div className="truncate font-semibold">{a.name ?? SPORT_LABEL[a.sport]}</div>
          <div className="text-xs text-zinc-500">
            {relativeDay(a.start_time)} om {timeOfDay(a.start_time)} · {SPORT_LABEL[a.sport]}
          </div>
        </div>
        <HighlightChips chips={chips} />
      </div>
      <dl className="grid shrink-0 grid-cols-1 gap-x-5 gap-y-1 text-right min-[420px]:grid-cols-2 sm:grid-cols-4">
        {hasDistance && <Stat label="Afstand" value={km(a.distance_m, units)} />}
        <Stat label="Tijd" value={durationShort(time)} />
        {hasDistance && (
          <Stat
            className="hidden sm:block"
            label={a.sport === "ride" ? "Snelheid" : "Tempo"}
            value={paceOrSpeed(a.sport, a.distance_m, time, units)}
          />
        )}
        {a.elevation_gain_m != null && a.elevation_gain_m > 0 && (
          <Stat className="hidden sm:block" label="Stijging" value={elevation(a.elevation_gain_m, units)} />
        )}
      </dl>
    </Link>
  );
}

function Stat({ label, value, className = "" }: { label: string; value: string; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">{label}</dt>
      <dd className="text-sm font-semibold whitespace-nowrap tabular-nums">{value}</dd>
    </div>
  );
}
