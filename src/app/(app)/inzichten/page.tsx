import { Suspense } from "react";
import Link from "next/link";
import { ChartNoAxesCombined } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getMyProfile } from "@/lib/profile-api";
import { highestHeartRate } from "@/lib/api";
import { activityWeeks, loadActivities, longestPerSport, personalRecords } from "@/lib/insights-api";
import {
  effortName,
  effortValue,
  formSeries,
  formStatus,
  milestones,
  mondayOf,
  sumWeeks,
  weekStreaks,
  weeklySeries,
  type Totals,
} from "@/lib/insights";
import { SPORT_LABEL, dateLong, durationShort, elevation, km, type Units } from "@/lib/format";
import { SportIcon } from "@/components/ui/SportIcon";
import { EmptyState, Loading, PageHeader } from "@/components/ui/PageHeader";
import { WeeklyBars } from "@/components/insights/WeeklyBars";
import { FormChart } from "@/components/insights/FormChart";
import { Milestones } from "@/components/insights/Milestones";

export default function InsightsPage() {
  return (
    <>
      <PageHeader title="Inzichten" subtitle="Je totalen, records, vorm en mijlpalen" />
      <Suspense fallback={<Loading />}>
        <Insights />
      </Suspense>
    </>
  );
}

/** Vandaag in Nederlandse tijd (de server draait in UTC). */
function today(): Date {
  return new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Amsterdam" }));
}

async function Insights() {
  const db = await createClient();
  const now = today();
  const since = new Date(now);
  since.setDate(since.getDate() - 220);
  const [profile, weeks, records, tops, loads, highestHr] = await Promise.all([
    getMyProfile(db),
    activityWeeks(db),
    personalRecords(db),
    longestPerSport(db),
    loadActivities(db, since),
    highestHeartRate(db),
  ]);
  const units: Units = profile?.units ?? "metric";

  if (!weeks.length) {
    return (
      <EmptyState icon={<ChartNoAxesCombined className="size-10" />} title="Nog geen inzichten">
        Zodra er activiteiten binnenkomen, zie je hier je totalen, records en vorm.
      </EmptyState>
    );
  }

  const thisWeek = mondayOf(now);
  const fourWeeks = mondayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 21));
  const yearStart = `${now.getFullYear()}-01-01`;
  const sports = [...new Set(weeks.map((w) => w.sport))].sort(
    (a, b) => sumWeeks(weeks, { sport: b }).time_s - sumWeeks(weeks, { sport: a }).time_s,
  );
  const streak = weekStreaks(
    weeks.filter((w) => w.activities > 0).map((w) => w.week),
    now,
  );
  const form = formSeries(loads, now, {
    restHr: profile?.resting_heart_rate,
    maxHr: profile?.max_heart_rate ?? highestHr,
    days: 90,
  });
  const status = formStatus(form[form.length - 1]);

  return (
    <div className="flex flex-col gap-5">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <PeriodTile label="Deze week" t={sumWeeks(weeks, { from: thisWeek })} units={units} />
        <PeriodTile label="Laatste 4 weken" t={sumWeeks(weeks, { from: fourWeeks })} units={units} />
        <PeriodTile label={`In ${now.getFullYear()}`} t={sumWeeks(weeks, { from: mondayOf(new Date(yearStart)) })} units={units} />
        <div className="card flex flex-col justify-between p-4">
          <h2 className="stat-label">Weken op rij actief</h2>
          <div className="stat-value mt-1">{streak.current}</div>
          <p className="text-xs text-zinc-500">Langste reeks: {streak.longest} weken</p>
        </div>
      </section>

      <section className="card p-4 md:p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="section-title">Tijd per week</h2>
          <span className="text-xs text-zinc-500">laatste 12 weken, alle sporten</span>
        </div>
        <WeeklyBars
          data={weeklySeries(weeks, now, 12).map((w) => ({
            week: w.week,
            value: w.totals.time_s / 3600,
            tooltip: `${durationShort(w.totals.time_s)} · ${km(w.totals.distance_m, units)} · ${w.totals.activities} activiteit${w.totals.activities === 1 ? "" : "en"}`,
          }))}
          unit="u"
        />
      </section>

      <section className="card p-4 md:p-5">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="section-title">Vorm</h2>
            <p className="mt-0.5 max-w-prose text-sm text-zinc-500">
              Geschat uit duur en hartslag van je activiteiten. Fitheid is je belasting van de afgelopen ~6 weken, vermoeidheid
              die van de afgelopen week. Vorm is het verschil.
            </p>
          </div>
          <div className="text-right">
            <div
              className={`chip ${status.tone === "warning" ? "bg-amber-100 text-amber-900" : status.tone === "good" ? "bg-emerald-50 text-emerald-800" : ""}`}
            >
              {status.label}
            </div>
            <p className="mt-1 max-w-56 text-xs text-zinc-500">{status.description}</p>
          </div>
        </div>
        <FormChart points={form} />
        {!profile?.max_heart_rate && (
          <p className="mt-2 text-xs text-zinc-500">
            Tip: stel je maximale en rusthartslag in bij{" "}
            <Link href="/instellingen" className="font-semibold text-brand-700 hover:underline">
              Instellingen
            </Link>{" "}
            voor een betere schatting.
          </p>
        )}
      </section>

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
            {sports.map((sport) => {
              const year = sumWeeks(weeks, { sport, from: mondayOf(new Date(yearStart)) });
              const all = sumWeeks(weeks, { sport });
              return (
                <tr key={sport} className="border-t border-zinc-100">
                  <td className="py-2.5">
                    <span className="flex items-center gap-2 font-semibold">
                      <SportIcon sport={sport} size="sm" /> {SPORT_LABEL[sport]}
                    </span>
                  </td>
                  <TotalCells year={year.activities} all={all.activities} format={(v) => v.toLocaleString("nl-NL")} />
                  <TotalCells year={year.distance_m} all={all.distance_m} format={(v) => km(v, units)} />
                  <TotalCells year={year.time_s} all={all.time_s} format={durationShort} />
                  <TotalCells year={year.elevation_gain_m} all={all.elevation_gain_m} format={(v) => elevation(v, units)} />
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-zinc-500">Bovenaan dit jaar, eronder alles.</p>
      </section>

      <section className="card p-4 md:p-5">
        <h2 className="section-title mb-3">Records</h2>
        <div className="grid gap-5 md:grid-cols-2">
          {sports.map((sport) => {
            const recs = records.filter((r) => r.sport === sport);
            const longest = tops.longest.get(sport);
            const climb = tops.mostElevation.get(sport);
            if (!recs.length && !longest && !climb) return null;
            return (
              <div key={sport}>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                  <SportIcon sport={sport} size="xs" /> {SPORT_LABEL[sport]}
                </h3>
                <ul className="divide-y divide-zinc-100 text-sm">
                  {longest?.distance_m ? (
                    <RecordRow label="Langste" value={km(longest.distance_m, units)} id={longest.id} date={longest.start_time} />
                  ) : null}
                  {climb?.elevation_gain_m ? (
                    <RecordRow label="Meeste hoogtemeters" value={elevation(climb.elevation_gain_m, units)} id={climb.id} date={climb.start_time} />
                  ) : null}
                  {recs
                    .sort((a, b) => (a.kind === b.kind ? a.target - b.target : a.kind === "distance" ? -1 : 1))
                    .map((r) => (
                      <RecordRow
                        key={`${r.kind}-${r.target}`}
                        label={r.kind === "power" ? `Vermogen ${effortName("power", r.target)}` : effortName("distance", r.target)}
                        value={effortValue(r.kind, r.value)}
                        id={r.activity_id}
                        date={r.start_time}
                      />
                    ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card p-4 md:p-5">
        <h2 className="section-title mb-3">Mijlpalen</h2>
        <Milestones items={milestones(weeks, now, units)} />
      </section>
    </div>
  );
}

function PeriodTile({ label, t, units }: { label: string; t: Totals; units: Units }) {
  return (
    <div className="card p-4">
      <h2 className="stat-label">{label}</h2>
      <div className="stat-value mt-1">{km(t.distance_m, units).replace(/,\d+ /, " ")}</div>
      <p className="text-xs text-zinc-500">
        {durationShort(t.time_s)} · {t.activities} activiteit{t.activities === 1 ? "" : "en"}
      </p>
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

function RecordRow({ label, value, id, date }: { label: string; value: string; id: string; date: string }) {
  return (
    <li>
      <Link href={`/activiteit/${id}`} className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-zinc-50">
        <span className="text-zinc-600">{label}</span>
        <span className="text-right">
          <span className="font-semibold tabular-nums">{value}</span>
          <span className="block text-xs text-zinc-400">{dateLong(date)}</span>
        </span>
      </Link>
    </li>
  );
}
