import { Suspense } from "react";
import Link from "next/link";
import { Activity as ActivityIcon, ChevronRight, Clock, Mountain, Route } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getConnections, listActivities, type ActivityListItem, type Connection } from "@/lib/api";
import { getMyProfile } from "@/lib/profile-api";
import { dateTime, distanceUnit, distanceValue, durationShort, elevation, type Units } from "@/lib/format";
import { SyncButton } from "@/components/SyncButton";
import { ActivityCard } from "@/components/activity/ActivityCard";
import { highlightsFor } from "@/lib/insights-api";
import { groupHighlights, highlightChips } from "@/lib/insights";
import { EmptyState, Loading, PageHeader } from "@/components/ui/PageHeader";

export default function Home() {
  return (
    <Suspense fallback={<Loading />}>
      <Activities />
    </Suspense>
  );
}

async function Activities() {
  const db = await createClient();
  const [activities, connections, profile] = await Promise.all([listActivities(db), getConnections(db), getMyProfile(db)]);
  const units = profile?.units ?? "metric";
  const highlights = groupHighlights(await highlightsFor(db, activities.map((a) => a.id)));
  const garmin = connections.find((c) => c.provider_id === "garmin");

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Activiteiten"
        subtitle={garmin?.last_synced_at ? `Garmin opgehaald ${dateTime(garmin.last_synced_at)} · automatisch elke 10 minuten` : undefined}
        actions={garmin && <SyncButton />}
      />

      {!garmin && (
        <div className="card flex flex-col gap-3 border-brand-200 bg-brand-50/60 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">Koppel je Garmin</p>
            <p className="text-sm text-zinc-600">Dan komen je runs en ritten automatisch binnen.</p>
          </div>
          <Link href="/instellingen#koppelingen" className="btn btn-primary">
            Garmin koppelen
          </Link>
        </div>
      )}
      {garmin?.last_error && <SyncProblem garmin={garmin} />}

      {activities.length > 0 && <WeekSummary activities={activities} units={units} />}

      {activities.length === 0 ? (
        <EmptyState icon={<ActivityIcon className="size-10" />} title="Nog geen activiteiten">
          Zodra je Garmin gekoppeld is, verschijnen je runs en ritten hier.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {activities.map((a) => (
            <li key={a.id}>
              <ActivityCard a={a} units={units} chips={highlightChips(highlights.get(a.id) ?? [], units)} />
            </li>
          ))}
        </ul>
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
        <Link href="/inzichten" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700">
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

/** Begrijpelijke melding als de Garmin-sync mislukt, met wat je kunt doen. */
function SyncProblem({ garmin }: { garmin: Connection }) {
  const needsKey = garmin.error_kind === "auth" || garmin.status === "error";
  return (
    <div className="card flex flex-col gap-3 border-red-200 bg-red-50 p-4 text-sm text-red-900 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          Garmin-sync mislukt
          {garmin.error_count > 1 && <span className="font-normal text-red-700"> · {garmin.error_count} keer op rij</span>}
          {garmin.last_synced_at && (
            <span className="font-normal text-red-700"> · laatst gelukt {dateTime(garmin.last_synced_at)}</span>
          )}
        </p>
        <p className="mt-0.5 text-red-800">{garmin.last_error}</p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Link href="/help/garmin#foutmeldingen-en-wat-je-doet" className="btn btn-secondary btn-sm">
          Uitleg
        </Link>
        {needsKey && (
          <Link href="/instellingen#koppelingen" className="btn btn-primary btn-sm">
            Nieuwe sleutel
          </Link>
        )}
      </div>
    </div>
  );
}
