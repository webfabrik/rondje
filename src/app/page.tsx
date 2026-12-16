import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getConnections, listActivities } from "@/lib/api";
import { SPORT_ICON, SPORT_LABEL, dateTime, duration, km, paceOrSpeed } from "@/lib/format";
import { SyncButton } from "@/components/SyncButton";

export default function Home() {
  return (
    <Suspense fallback={<p className="text-zinc-500">Laden…</p>}>
      <Activities />
    </Suspense>
  );
}

async function Activities() {
  const db = await createClient();
  const [activities, connections] = await Promise.all([listActivities(db), getConnections(db)]);
  const garmin = connections.find((c) => c.provider_id === "garmin");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Activiteiten</h1>
        {garmin && <SyncButton />}
      </div>

      {!garmin && (
        <div className="rounded-lg border border-orange-200 bg-orange-50 p-4 text-sm">
          Nog geen Garmin gekoppeld.{" "}
          <Link href="/instellingen" className="font-medium text-orange-700 underline">
            Koppel je Garmin
          </Link>{" "}
          om je runs en ritten automatisch binnen te halen.
        </div>
      )}
      {garmin?.last_error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Laatste Garmin-sync mislukte: {garmin.last_error}
        </div>
      )}
      {garmin?.last_synced_at && (
        <p className="text-xs text-zinc-500">Laatst opgehaald: {dateTime(garmin.last_synced_at)} (automatisch elk uur)</p>
      )}

      {activities.length === 0 ? (
        <p className="text-zinc-500">Nog geen activiteiten.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {activities.map((a) => (
            <li key={a.id}>
              <Link
                href={`/activiteit/${a.id}`}
                className="flex items-center gap-4 rounded-lg border border-zinc-200 bg-white p-4 hover:border-orange-300"
              >
                <span className="text-2xl" title={SPORT_LABEL[a.sport]}>
                  {SPORT_ICON[a.sport]}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{a.name ?? SPORT_LABEL[a.sport]}</div>
                  <div className="text-xs text-zinc-500">{dateTime(a.start_time)}</div>
                </div>
                <div className="grid grid-cols-3 gap-4 text-right text-sm">
                  <span>{km(a.distance_m)}</span>
                  <span>{duration(a.moving_time_s ?? a.elapsed_time_s)}</span>
                  <span>{paceOrSpeed(a.sport, a.distance_m, a.moving_time_s ?? a.elapsed_time_s)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
