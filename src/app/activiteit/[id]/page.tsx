import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Download } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getActivity, getStreams, highestHeartRate, rawFileUrl, routesForActivity, type ActivityDetail } from "@/lib/api";
import { getMyProfile } from "@/lib/profile-api";
import { buildSummary, buildView, type ActivitySummary } from "@/lib/activity-view";
import {
  SPORT_LABEL,
  dateLong,
  distanceUnit,
  distanceValue,
  duration,
  durationShort,
  elevation,
  pace,
  speed,
  usesPace,
  type Units,
} from "@/lib/format";
import { SaveRouteButton } from "@/components/SaveRouteButton";
import { SportIcon } from "@/components/ui/SportIcon";
import { Loading } from "@/components/ui/PageHeader";
import { ActivityAnalysis } from "@/components/activity/ActivityAnalysis";

export default function ActivityPage(props: PageProps<"/activiteit/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Activity params={props.params} />
    </Suspense>
  );
}

async function Activity({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await createClient();
  const [a, s, profile, savedRoutes] = await Promise.all([
    getActivity(db, id),
    getStreams(db, id),
    getMyProfile(db),
    routesForActivity(db, id),
  ]);
  if (!a) notFound();
  const units: Units = profile?.units ?? "metric";
  const maxHr = profile?.max_heart_rate ?? (await highestHeartRate(db));
  const fitUrl = a.raw_file_path ? await rawFileUrl(db, a.raw_file_path).catch(() => null) : null;
  const sum = buildSummary(a, s, { maxHr, zoneBounds: profile?.hr_zones ?? null });
  const view = s?.time_s?.length ? buildView(a, s, units) : null;
  const hasGps = view?.coords.some((c) => c != null) ?? false;

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <div>
        <Link href="/" className="inline-flex items-center gap-1 text-sm font-medium text-zinc-500 hover:text-zinc-900">
          <ChevronLeft className="size-4" /> Activiteiten
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <SportIcon sport={a.sport} size="lg" />
            <div className="min-w-0">
              <h1 className="page-title truncate">{a.name ?? SPORT_LABEL[a.sport]}</h1>
              <p className="mt-0.5 text-sm text-zinc-500 first-letter:uppercase">{dateLong(a.start_time)}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="chip">{SPORT_LABEL[a.sport]}</span>
                {a.sub_sport && <span className="chip">{subSport(a.sub_sport)}</span>}
                <span className="chip">{a.provider_id === "garmin" ? "Garmin" : a.provider_id}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasGps && <SaveRouteButton activityId={a.id} defaultName={a.name ?? SPORT_LABEL[a.sport]} existing={savedRoutes} />}
            {fitUrl && (
              <a href={fitUrl} className="btn btn-ghost" title=".FIT-bestand downloaden">
                <Download className="size-4" /> .FIT
              </a>
            )}
          </div>
        </div>
      </div>

      <HeadlineStats a={a} sum={sum} units={units} />
      <DetailStats a={a} sum={sum} units={units} />

      {view && <ActivityAnalysis view={view} />}

      {sum.zones && <Zones sum={sum} />}
    </div>
  );
}

function subSport(v: string) {
  const t = v.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function HeadlineStats({ a, sum, units }: { a: ActivityDetail; sum: ActivitySummary; units: Units }) {
  const hasDist = (a.distance_m ?? 0) > 0;
  const isPace = usesPace(a.sport);
  const tiles: [string, string, string?][] = [];
  if (hasDist) tiles.push(["Afstand", distanceValue(a.distance_m!, units), distanceUnit(units)]);
  tiles.push(["Beweegtijd", duration(sum.movingTime ?? a.elapsed_time_s)]);
  if (hasDist && sum.avgSpeed) {
    const v = isPace ? pace(sum.avgSpeed, units) : speed(sum.avgSpeed, units);
    const [num, ...unit] = v.split(" ");
    tiles.push([isPace ? "Gem. tempo" : "Gem. snelheid", num, unit.join(" ")]);
  }
  if (sum.gain != null && sum.gain > 0) {
    const [num, unit] = elevation(sum.gain, units).split(" ");
    tiles.push(["Stijging", num, unit]);
  } else if (sum.avgHr) tiles.push(["Gem. hartslag", String(sum.avgHr), "bpm"]);
  return (
    <section className="card grid grid-cols-2 divide-zinc-100 sm:grid-cols-4 sm:divide-x">
      {tiles.map(([label, value, unit]) => (
        <div key={label} className="px-4 py-4 md:px-5">
          <div className="stat-label">{label}</div>
          <div className="mt-1 text-2xl font-bold tracking-tight tabular-nums md:text-3xl">
            {value}
            {unit && <span className="ml-1 text-base font-semibold text-zinc-400">{unit}</span>}
          </div>
        </div>
      ))}
    </section>
  );
}

function DetailStats({ a, sum, units }: { a: ActivityDetail; sum: ActivitySummary; units: Units }) {
  const isPace = usesPace(a.sport);
  const items: [string, string | null][] = [
    ["Verstreken tijd", a.elapsed_time_s ? durationShort(a.elapsed_time_s) : null],
    [isPace ? "Snelste tempo" : "Max. snelheid", sum.maxSpeed ? (isPace ? pace(sum.maxSpeed, units) : speed(sum.maxSpeed, units)) : null],
    ["Gem. hartslag", sum.avgHr ? `${sum.avgHr} bpm` : null],
    ["Max. hartslag", sum.maxHr ? `${sum.maxHr} bpm` : null],
    ["Daling", sum.loss ? elevation(sum.loss, units) : null],
    ["Hoogste punt", sum.maxAltitude != null ? elevation(sum.maxAltitude, units) : null],
    ["Cadans", sum.avgCadence ? `${sum.avgCadence} ${a.sport === "run" ? "spm" : "rpm"}` : null],
    ["Gem. vermogen", sum.avgPower ? `${sum.avgPower} W` : null],
    ["Normalized Power", sum.np ? `${sum.np} W` : null],
    ["Max. vermogen", sum.maxPower ? `${sum.maxPower} W` : null],
    ["Calorieën", a.calories ? `${a.calories.toLocaleString("nl-NL")} kcal` : null],
    ["Temperatuur", sum.avgTemp != null ? `${Math.round(sum.avgTemp)} °C` : null],
  ];
  const shown = items.filter((i): i is [string, string] => i[1] != null);
  if (!shown.length) return null;
  return (
    <section className="card grid grid-cols-2 gap-x-4 gap-y-4 p-4 sm:grid-cols-3 md:p-5 lg:grid-cols-6">
      {shown.map(([k, v]) => (
        <div key={k}>
          <div className="text-xs text-zinc-500">{k}</div>
          <div className="mt-0.5 font-semibold tabular-nums">{v}</div>
        </div>
      ))}
    </section>
  );
}

function Zones({ sum }: { sum: ActivitySummary }) {
  const zones = sum.zones!;
  return (
    <section className="card p-4 md:p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title">Hartslagzones</h2>
        <Link href="/instellingen#hartslag" className="text-xs text-zinc-500 hover:text-zinc-900">
          Op basis van max. {sum.zonesMaxHr} bpm · aanpassen
        </Link>
      </div>
      <div className="mb-5 flex h-3 overflow-hidden rounded-full bg-zinc-100">
        {zones.map((z) => (
          <div key={z.zone} style={{ width: `${z.pct * 100}%`, background: `var(--color-zone-${z.zone})` }} />
        ))}
      </div>
      <ul className="flex flex-col gap-2.5">
        {[...zones].reverse().map((z) => (
          <li key={z.zone} className="grid grid-cols-[5.5rem_1fr_4rem_3rem] items-center gap-3 text-sm sm:grid-cols-[9rem_1fr_5rem_3rem]">
            <span className="flex items-center gap-2">
              <span className="grid size-6 place-items-center rounded-md text-[11px] font-bold text-white" style={{ background: `var(--color-zone-${z.zone})` }}>
                Z{z.zone}
              </span>
              <span className="hidden text-zinc-700 sm:inline">{z.name}</span>
            </span>
            <div className="h-2 rounded-full bg-zinc-100">
              <div className="h-2 rounded-full" style={{ width: `${Math.max(z.pct * 100, z.seconds ? 1 : 0)}%`, background: `var(--color-zone-${z.zone})` }} />
            </div>
            <span className="text-right text-zinc-500 tabular-nums">
              {z.max == null ? `>${z.min}` : z.zone === 1 ? `<${z.max}` : `${z.min}–${z.max}`}
            </span>
            <span className="text-right font-semibold tabular-nums">{Math.round(z.pct * 100)}%</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
