import { Suspense } from "react";
import Link from "next/link";
import { ChartNoAxesCombined, ChevronDown } from "lucide-react";
import type { Sport } from "@/lib/connectors/types";
import { createClient } from "@/lib/supabase/server";
import { getMyProfile } from "@/lib/profile-api";
import { activityWeeks, numberActivities } from "@/lib/insights-api";
import { mondayOf, sumWeeks } from "@/lib/insights";
import {
  displayLabel,
  displaySpeed,
  fastest,
  fastestMinDistance,
  median,
  speedBins,
  speedSample,
  speedUnit,
  yearOf,
  yearRows,
  yearsOf,
  type NumberActivity,
} from "@/lib/speed-stats";
import { distanceBuckets, distanceLabel, filterHref } from "@/lib/activity-filter";
import { SPORT_LABEL, dateLong, durationShort, elevation, km, usesPace, type Units } from "@/lib/format";
import { SportIcon } from "@/components/ui/SportIcon";
import { EmptyState, Loading, PageHeader } from "@/components/ui/PageHeader";
import { InsightsTabs, TAB_SUBTITLE } from "@/components/insights/InsightsTabs";
import { HorizontalBars } from "@/components/insights/HorizontalBars";

const SPORTS: Sport[] = ["ride", "run", "walk", "hike", "swim", "other"];

export default function NumbersPage(props: PageProps<"/inzichten/cijfers">) {
  return (
    <>
      <PageHeader title="Inzichten" subtitle={TAB_SUBTITLE.cijfers} />
      <InsightsTabs active="cijfers" />
      <Suspense fallback={<Loading />}>
        <Numbers searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function Numbers({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const db = await createClient();
  const now = new Date();
  const [profile, weeks, acts] = await Promise.all([getMyProfile(db), activityWeeks(db), numberActivities(db)]);
  const units: Units = profile?.units ?? "metric";

  if (!acts.length) {
    return (
      <EmptyState icon={<ChartNoAxesCombined className="size-10" />} title="Nog geen cijfers">
        Zodra er activiteiten binnenkomen, zie je hier je totalen, snelheid en tempo.
      </EmptyState>
    );
  }

  // Sporten op volgorde van aantal; standaard de meest gedane met afstand (meestal fietsen of lopen).
  const count = (s: Sport) => acts.filter((a) => a.sport === s).length;
  const sports = SPORTS.filter((s) => count(s) > 0).sort((a, b) => count(b) - count(a));
  const wanted = one(sp.sport) as Sport | undefined;
  const sport: Sport = wanted && sports.includes(wanted) ? wanted : (sports.find((s) => s !== "other") ?? sports[0]);
  const years = yearsOf(acts, sport);
  const yearParam = Number(one(sp.jaar));
  const year = years.includes(yearParam) ? yearParam : undefined;
  const sel = acts.filter((a) => a.sport === sport && (!year || yearOf(a.start_time) === year));

  const href = (s: Sport, y?: number) => `/inzichten/cijfers?sport=${s}${y ? `&jaar=${y}` : ""}`;
  const yearStart = `${now.getFullYear()}-01-01`;
  const allSports = [...new Set(weeks.map((w) => w.sport))].sort(
    (a, b) => sumWeeks(weeks, { sport: b }).time_s - sumWeeks(weeks, { sport: a }).time_s,
  );

  return (
    <div className="flex flex-col gap-5">
      <section className="card overflow-x-auto p-4 md:p-5">
        <h2 className="section-title mb-3">Totalen per sport</h2>
        <table className="w-full min-w-[480px] text-sm">
          <thead>
            <tr className="text-left">
              <th className="stat-label pb-2 font-semibold">Sport</th>
              <th className="stat-label pb-2 text-right font-semibold">Activiteiten</th>
              <th className="stat-label pb-2 text-right font-semibold">Afstand</th>
              <th className="stat-label pb-2 text-right font-semibold">Tijd</th>
              <th className="stat-label pb-2 text-right font-semibold">Stijging</th>
            </tr>
          </thead>
          <tbody>
            {allSports.map((s) => {
              const y = sumWeeks(weeks, { sport: s, from: mondayOf(new Date(yearStart)) });
              const all = sumWeeks(weeks, { sport: s });
              return (
                <tr key={s} className="border-t border-zinc-100">
                  <td className="py-2.5">
                    <span className="flex items-center gap-2 font-semibold">
                      <SportIcon sport={s} size="sm" /> {SPORT_LABEL[s]}
                    </span>
                  </td>
                  <TotalCells year={y.activities} all={all.activities} format={(v) => v.toLocaleString("nl-NL")} />
                  <TotalCells year={y.distance_m} all={all.distance_m} format={(v) => km(v, units)} />
                  <TotalCells year={y.time_s} all={all.time_s} format={durationShort} />
                  <TotalCells year={y.elevation_gain_m} all={all.elevation_gain_m} format={(v) => elevation(v, units)} />
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-zinc-500">Bovenaan {now.getFullYear()}, eronder alles.</p>
      </section>

      <section className="flex flex-col gap-3" aria-label="Kies sport en jaar">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Sport">
          {sports.map((s) => (
            <Link key={s} href={href(s)} className={chip(s === sport)} aria-current={s === sport ? "true" : undefined}>
              <SportIcon sport={s} size="xs" /> {SPORT_LABEL[s]}
            </Link>
          ))}
        </div>
        {years.length > 1 && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Jaar">
            <Link href={href(sport)} className={chip(!year)} aria-current={!year ? "true" : undefined}>
              Alle jaren
            </Link>
            {/* Lijstje dat openklapt, zonder JavaScript. key: na een keuze weer dicht. */}
            <details key={`${sport}-${year ?? "alle"}`} className="group relative">
              <summary className={`${chip(!!year)} cursor-pointer list-none [&::-webkit-details-marker]:hidden`} aria-label="Kies een jaar">
                {year ?? "Kies jaar"}
                <ChevronDown className="size-3.5 transition group-open:rotate-180" aria-hidden="true" />
              </summary>
              <ul className="card absolute left-0 z-20 mt-1 max-h-72 w-32 overflow-y-auto p-1 shadow-lg" aria-label="Jaren">
                {years.map((y) => (
                  <li key={y}>
                    <Link
                      href={href(sport, y)}
                      aria-current={y === year ? "true" : undefined}
                      className={`block rounded-lg px-3 py-1.5 text-sm tabular-nums hover:bg-zinc-100 ${y === year ? "font-semibold text-zinc-900" : "text-zinc-700"}`}
                    >
                      {y}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          </div>
        )}
      </section>

      <SportNumbers acts={sel} all={acts} sport={sport} year={year} units={units} />
    </div>
  );
}

function SportNumbers({
  acts,
  all,
  sport,
  year,
  units,
}: {
  acts: NumberActivity[];
  all: NumberActivity[];
  sport: Sport;
  year?: number;
  units: Units;
}) {
  const sample = speedSample(acts, sport);
  const pace = usesPace(sport);
  const unit = speedUnit(sport, units);
  const typical = median(sample.map((s) => s.mps));
  const distance = acts.reduce((s, a) => s + (a.distance_m ?? 0), 0);
  const withDistance = acts.filter((a) => (a.distance_m ?? 0) > 0);
  const bins = speedBins(
    sample.map((s) => s.mps),
    sport,
    units,
  );
  const top = fastest(acts, sport);
  const perYear = yearRows(all, sport);
  // Uit de lijst springen naar het eind van het gekozen jaar.
  const tot = year ? `${year}-12` : undefined;
  const fmt = (mps: number | null) => (mps ? `${displayLabel(displaySpeed(mps, sport, units), sport)} ${unit}` : "–");
  const avgTitle = pace ? "Gemiddeld tempo" : "Gemiddelde snelheid";
  const typicalTitle = pace ? "Typisch tempo" : "Typische snelheid";

  return (
    <>
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Activiteiten" value={acts.length.toLocaleString("nl-NL")} note={year ? `in ${year}` : "alle jaren"} />
        <Tile label="Afstand" value={km(distance, units).replace(/,\d+ /, " ")} note={durationShort(acts.reduce((s, a) => s + (a.moving_time_s ?? a.elapsed_time_s ?? 0), 0))} />
        <Tile
          label={typicalTitle}
          value={typical ? displayLabel(displaySpeed(typical, sport, units), sport) : "–"}
          note={`${unit} · de middelste van je ${sport === "ride" ? "ritten" : "activiteiten"}`}
        />
        <Tile
          label="Gemiddelde afstand"
          value={withDistance.length ? km(distance / withDistance.length, units) : "–"}
          note={withDistance.length ? `langste ${km(Math.max(...withDistance.map((a) => a.distance_m ?? 0)), units)}` : ""}
        />
      </section>

      {bins.length > 1 && (
        <section className="card p-4 md:p-5">
          <div className="mb-3">
            <h2 className="section-title">{avgTitle}</h2>
            <p className="mt-0.5 text-sm text-zinc-500">
              Hoe vaak je {pace ? "dit tempo" : "deze snelheid"} gemiddeld haalde ({unit}). Tik op een balk voor die{" "}
              {sport === "ride" ? "ritten" : sport === "run" ? "runs" : "activiteiten"}.
            </p>
          </div>
          <HorizontalBars
            label={`Verdeling ${avgTitle.toLowerCase()}`}
            rows={bins.map((b) => ({
              key: b.label,
              label: b.label,
              value: b.count,
              href: filterHref({ sport, labels: [], minKmh: b.minKmh, maxKmh: b.maxKmh }, tot),
              title: `${b.count} keer gemiddeld ${b.label} ${unit}`,
            }))}
          />
        </section>
      )}

      {sport !== "other" && (
        <section className="card p-4 md:p-5">
          <h2 className="section-title mb-3">Afstand</h2>
          <HorizontalBars
            label="Verdeling afstand"
            rows={distanceBuckets(sport).map(([min, max]) => ({
              key: `${min}-${max}`,
              label: distanceLabel(min, max),
              value: acts.filter((a) => (a.distance_m ?? 0) >= min * 1000 && (max === undefined || (a.distance_m ?? 0) < max * 1000)).length,
              href: filterHref({ sport, labels: [], minKm: min || undefined, maxKm: max }, tot),
            }))}
          />
        </section>
      )}

      {top.length > 0 && (
        <section className="card p-4 md:p-5">
          <h2 className="section-title">{pace ? "Snelste gemiddelde tempo" : "Hoogste gemiddelde snelheid"}</h2>
          <p className="mb-2 text-sm text-zinc-500">Vanaf {km(fastestMinDistance(sport), units).replace(/,0+ /, " ")}{year ? `, in ${year}` : ""}.</p>
          <ol className="divide-y divide-zinc-100 text-sm">
            {top.map(({ a, mps }, i) => (
              <li key={a.id}>
                <Link href={`/activiteit/${a.id}`} className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-zinc-50">
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="w-4 text-right text-xs font-semibold text-zinc-400 tabular-nums">{i + 1}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{a.name ?? SPORT_LABEL[sport]}</span>
                      <span className="block text-xs text-zinc-400">
                        {dateLong(a.start_time)} · {km(a.distance_m, units)}
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{fmt(mps)}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      {perYear.length > 1 && (
        <section className="card overflow-x-auto p-4 md:p-5">
          <h2 className="section-title mb-3">Per jaar</h2>
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="text-left">
                <th className="stat-label pb-2 font-semibold">Jaar</th>
                <th className="stat-label pb-2 text-right font-semibold">Aantal</th>
                <th className="stat-label pb-2 text-right font-semibold">Afstand</th>
                <th className="stat-label pb-2 text-right font-semibold">{typicalTitle}</th>
                <th className="stat-label pb-2 text-right font-semibold">{pace ? "Snelste" : "Hoogste"}</th>
                <th className="stat-label pb-2 text-right font-semibold">Langste</th>
              </tr>
            </thead>
            <tbody>
              {perYear.map((r) => (
                <tr key={r.year} className={`border-t border-zinc-100 ${r.year === year ? "bg-brand-50/60" : ""}`}>
                  <td className="py-2">
                    <Link href={`/inzichten/cijfers?sport=${sport}&jaar=${r.year}`} className="font-semibold hover:underline">
                      {r.year}
                    </Link>
                  </td>
                  <td className="py-2 text-right tabular-nums">{r.activities}</td>
                  <td className="py-2 text-right tabular-nums">{km(r.distance_m, units)}</td>
                  <td className="py-2 text-right font-semibold tabular-nums">{fmt(r.medianMps)}</td>
                  <td className="py-2 text-right tabular-nums">{fmt(r.bestMps)}</td>
                  <td className="py-2 text-right tabular-nums">{r.longest_m ? km(r.longest_m, units) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-zinc-500">
            {typicalTitle} = de middelste van dat jaar: de helft van je {sport === "ride" ? "ritten" : "activiteiten"} was sneller, de
            helft langzamer. Eén uitschieter verandert dat niet.
          </p>
        </section>
      )}
    </>
  );
}

function chip(active: boolean) {
  return `inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium whitespace-nowrap ring-1 transition ring-inset ${
    active ? "bg-zinc-900 text-white ring-zinc-900" : "bg-white text-zinc-700 ring-zinc-200 hover:bg-zinc-50"
  }`;
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="card p-4">
      <h3 className="stat-label">{label}</h3>
      <div className="stat-value mt-1">{value}</div>
      {note && <p className="text-xs text-zinc-500">{note}</p>}
    </div>
  );
}

function TotalCells({ year, all, format }: { year: number; all: number; format: (v: number) => string }) {
  return (
    <td className="py-2.5 text-right tabular-nums">
      <div className="font-semibold">{format(year)}</div>
      <div className="text-xs text-zinc-500">{format(all)}</div>
    </td>
  );
}
