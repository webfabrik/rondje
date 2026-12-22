import { Suspense } from "react";
import Link from "next/link";
import { Activity as ActivityIcon, ChevronRight, Clock, Mountain, Route, SearchX } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { canSyncNow, sourceLabel } from "@/lib/sync-sources";
import { activityMonths, getConnections, searchActivities, type ActivityListItem, type Connection } from "@/lib/api";
import { getMyProfile } from "@/lib/profile-api";
import { dateTime, distanceUnit, distanceValue, durationShort, elevation, type Units } from "@/lib/format";
import { ActivityFeed } from "@/components/activities/ActivityFeed";
import { FilterBar } from "@/components/activities/FilterBar";
import { Timeline } from "@/components/activities/Timeline";
import {
  buildTimeline,
  filterHref,
  filterToRpc,
  isFiltered,
  monthEnd,
  PAGE_SIZE,
  parseFilter,
  parseMonth,
} from "@/lib/activity-filter";
import { highlightsFor } from "@/lib/insights-api";
import { groupHighlights, highlightChips } from "@/lib/insights";
import { EmptyState, Loading, PageHeader } from "@/components/ui/PageHeader";

export default function Home(props: PageProps<"/">) {
  return (
    <Suspense fallback={<Loading />}>
      <Activities searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Activities({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const filter = parseFilter(sp);
  const month = parseMonth(typeof sp.tot === "string" ? sp.tot : undefined);
  const rpc = filterToRpc(filter);
  const db = await createClient();
  const filtered = isFiltered(filter);
  const [activities, months, connections, profile, newest] = await Promise.all([
    searchActivities(db, rpc, { before: month ? monthEnd(month) : undefined, limit: PAGE_SIZE }),
    activityMonths(db, rpc),
    getConnections(db),
    getMyProfile(db),
    // "Deze week" blijft altijd staan (ook met filters of na een sprong), anders verspringt de pagina.
    // Dan halen we de nieuwste activiteiten apart op, zonder filter.
    filtered || month ? searchActivities(db, {}, { limit: 50 }) : null,
  ]);
  const units = profile?.units ?? "metric";
  const latest = newest ?? activities;
  const highlights = groupHighlights(await highlightsFor(db, activities.map((a) => a.id)));
  const chips = Object.fromEntries(activities.map((a) => [a.id, highlightChips(highlights.get(a.id) ?? [], units)]));
  const connected = connections.some((c) => canSyncNow(c.provider_id));
  const total = months.reduce((s, m) => s + m.activities, 0);
  const timeline = buildTimeline(months);
  // Na een sprong: zijn er nieuwere activiteiten dan de gekozen maand?
  const hasNewer = !!month && months.some((m) => m.month.slice(0, 7) > month);

  return (
    <div className="flex flex-col gap-5">
      {/* Ophalen staat als icoon in de kopbalk en, met de laatste stand, op de Jij-pagina. */}
      <PageHeader title="Activiteiten" />

      {!connected && (
        <div className="card flex flex-col gap-3 border-brand-200 bg-brand-50/60 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">Koppel je horloge of fietscomputer</p>
            <p className="text-sm text-zinc-600">Dan komen je runs en ritten automatisch binnen.</p>
          </div>
          <Link href="/instellingen#koppelingen" className="btn btn-primary">
            Koppelen
          </Link>
        </div>
      )}
      {connections.filter((c) => c.last_error).map((c) => <SyncProblem key={c.id} connection={c} />)}

      {latest.length > 0 && <WeekSummary activities={latest} units={units} />}

      {total === 0 && !filtered ? (
        <EmptyState icon={<ActivityIcon className="size-10" />} title="Nog geen activiteiten">
          Zodra je een bron gekoppeld hebt, verschijnen je runs en ritten hier.
        </EmptyState>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_12rem] lg:items-start">
          <div className="flex min-w-0 flex-col gap-4">
            <FilterBar filter={filter} total={total} />
            {filter.group && (
              <p className="card flex flex-wrap items-center gap-x-2 gap-y-1 border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                <span className="font-semibold">Alle keren dat je dit rondje deed.</span>
                <Link href={filterHref({ ...filter, group: undefined })} className="font-semibold underline">
                  Toon alles
                </Link>
              </p>
            )}
            <Timeline variant="mobile" years={timeline} filter={filter} active={month} />
            {activities.length === 0 ? (
              <EmptyState icon={<SearchX className="size-10" />} title="Niets gevonden">
                Geen activiteiten met deze filters.{" "}
                <Link href="/" className="font-semibold text-brand-700">
                  Wis filters
                </Link>
              </EmptyState>
            ) : (
              <ActivityFeed
                key={filterHref(filter, month)}
                initial={activities}
                initialChips={chips}
                filter={rpc}
                months={months}
                units={units}
                hasNewer={hasNewer}
              />
            )}
          </div>
          <Timeline variant="desktop" years={timeline} filter={filter} active={month} />
        </div>
      )}
    </div>
  );
}

/** Totalen van de huidige week (maandag t/m zondag, Nederlandse tijd). */
function WeekSummary({ activities, units }: { activities: ActivityListItem[]; units: Units }) {
  const now = new Date();
  const day = (now.getDay() + 6) % 7;
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - day);
  const week = activities.filter((a) => new Date(a.start_time) >= monday);
  const dist = week.reduce((s, a) => s + (a.distance_m ?? 0), 0);
  const time = week.reduce((s, a) => s + (a.moving_time_s ?? a.elapsed_time_s ?? 0), 0);
  const elev = week.reduce((s, a) => s + (a.elevation_gain_m ?? 0), 0);
  const tiles = [
    { icon: ActivityIcon, label: "Activiteiten", value: String(week.length) },
    { icon: Route, label: "Afstand", value: `${distanceValue(dist, units, 1)} ${distanceUnit(units)}` },
    { icon: Clock, label: "Tijd", value: durationShort(time) },
    { icon: Mountain, label: "Stijging", value: elevation(elev, units) },
  ];
  return (
    <section className="card p-4 md:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="stat-label">Deze week</h2>
        <Link href="/inzichten" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-700">
          Alle inzichten <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {tiles.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-zinc-100 text-zinc-500">
              <Icon className="size-[18px]" />
            </span>
            <div>
              <div className="text-lg leading-tight font-bold tabular-nums">{value}</div>
              <div className="text-xs text-zinc-500">{label}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Begrijpelijke melding als de sync van een bron mislukt, met wat je kunt doen. */
function SyncProblem({ connection: c }: { connection: Connection }) {
  const needsAccess = c.error_kind === "auth" || c.status === "error";
  return (
    <div className="card flex flex-col gap-3 border-red-200 bg-red-50 p-4 text-sm text-red-900 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {sourceLabel(c.provider_id)}-sync mislukt
          {c.error_count > 1 && <span className="font-normal text-red-700"> · {c.error_count} keer op rij</span>}
          {c.last_synced_at && (
            <span className="font-normal text-red-700"> · laatst gelukt {dateTime(c.last_synced_at)}</span>
          )}
        </p>
        <p className="mt-0.5 text-red-800">{c.last_error}</p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Link href={`/help/${c.provider_id}#foutmeldingen-en-wat-je-doet`} className="btn btn-secondary btn-sm">
          Uitleg
        </Link>
        {needsAccess && (
          <Link href="/instellingen#koppelingen" className="btn btn-primary btn-sm">
            {c.provider_id === "garmin" ? "Nieuwe sleutel" : "Opnieuw koppelen"}
          </Link>
        )}
      </div>
    </div>
  );
}
