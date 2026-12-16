import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getActivity, getStreams, rawFileUrl, routesForActivity } from "@/lib/api";
import { SaveRouteButton } from "@/components/SaveRouteButton";
import { SPORT_ICON, SPORT_LABEL, dateTime, duration, km, paceLabel, paceOrSpeed } from "@/lib/format";
import { RouteMap } from "@/components/RouteMap";
import { LineChart } from "@/components/LineChart";

export default function ActivityPage(props: PageProps<"/activiteit/[id]">) {
  return (
    <Suspense fallback={<p className="text-zinc-500">Laden…</p>}>
      <Activity params={props.params} />
    </Suspense>
  );
}

async function Activity({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createClient();
  const a = await getActivity(db, id);
  if (!a) notFound();
  const s = await getStreams(db, id);
  const fitUrl = a.raw_file_path ? await rawFileUrl(db, a.raw_file_path) : null;
  const savedRoutes = await routesForActivity(db, id);

  const coords: [number, number][] = [];
  if (s?.lat && s?.lng) {
    for (let i = 0; i < s.lat.length; i++) {
      const la = s.lat[i];
      const ln = s.lng[i];
      if (la != null && ln != null) coords.push([ln, la]);
    }
  }
  const time = a.moving_time_s ?? a.elapsed_time_s;
  const xKm = (s?.distance_m ?? s?.time_s ?? []).map((v, i) => (s?.distance_m ? (v ?? 0) / 1000 : i));

  const stats: [string, string][] = [
    ["Afstand", km(a.distance_m)],
    ["Tijd", duration(time)],
    [paceLabel(a.sport), paceOrSpeed(a.sport, a.distance_m, time)],
    ["Gem. hartslag", a.avg_heart_rate ? `${a.avg_heart_rate} bpm` : "–"],
    ["Max. hartslag", a.max_heart_rate ? `${a.max_heart_rate} bpm` : "–"],
    ["Hoogtemeters", a.elevation_gain_m != null ? `${Math.round(a.elevation_gain_m)} m` : "–"],
    ["Cadans", a.avg_cadence ? `${a.avg_cadence} ${a.sport === "run" ? "spm" : "rpm"}` : "–"],
    ["Vermogen", a.avg_power_w ? `${a.avg_power_w} W` : "–"],
    ["Calorieën", a.calories ? `${a.calories} kcal` : "–"],
  ];

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link href="/" className="text-sm text-zinc-500 hover:text-zinc-800">
          ← Alle activiteiten
        </Link>
        <h1 className="mt-1 text-2xl font-semibold">
          {SPORT_ICON[a.sport]} {a.name ?? SPORT_LABEL[a.sport]}
        </h1>
        <p className="text-sm text-zinc-500">
          {dateTime(a.start_time)} · {SPORT_LABEL[a.sport]}
          {a.sub_sport ? ` (${a.sub_sport.replaceAll("_", " ")})` : ""}
          {fitUrl && (
            <>
              {" · "}
              <a href={fitUrl} className="underline">
                .FIT downloaden
              </a>
            </>
          )}
        </p>
      </div>

      <dl className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {stats
          .filter(([, v]) => v !== "–")
          .map(([k, v]) => (
            <div key={k} className="rounded-lg border border-zinc-200 bg-white p-3">
              <dt className="text-xs text-zinc-500">{k}</dt>
              <dd className="text-lg font-semibold">{v}</dd>
            </div>
          ))}
      </dl>

      {coords.length >= 2 && (
        <SaveRouteButton activityId={a.id} defaultName={a.name ?? SPORT_LABEL[a.sport]} existing={savedRoutes} />
      )}
      <RouteMap coords={coords} />

      {s?.heart_rate && <LineChart label="Hartslag" unit="bpm" x={xKm} y={s.heart_rate} color="#dc2626" />}
      {s?.altitude_m && <LineChart label="Hoogte" unit="m" x={xKm} y={s.altitude_m} color="#0d9488" />}
    </div>
  );
}
