import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getRoute } from "@/lib/api";
import { SPORT_ICON, SPORT_LABEL, km } from "@/lib/format";
import { RouteMap } from "@/components/RouteMap";
import { LineChart } from "@/components/LineChart";
import { RouteActions } from "@/components/RouteActions";

export default function RoutePage(props: PageProps<"/routes/[id]">) {
  return (
    <Suspense fallback={<p className="text-zinc-500">Laden…</p>}>
      <Route params={props.params} />
    </Suspense>
  );
}

/** Cumulatieve afstand in km langs de lijn (voor het hoogteprofiel). */
function cumulativeKm(c: [number, number][]) {
  const R = 6371;
  const out = [0];
  for (let i = 1; i < c.length; i++) {
    const [lo1, la1] = c[i - 1].map((v) => (v * Math.PI) / 180);
    const [lo2, la2] = c[i].map((v) => (v * Math.PI) / 180);
    const a = Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin((lo2 - lo1) / 2) ** 2;
    out.push(out[i - 1] + 2 * R * Math.asin(Math.sqrt(a)));
  }
  return out;
}

async function Route({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await getRoute(await createClient(), id);
  if (!r) notFound();
  const coords = r.geojson.coordinates;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link href="/routes" className="text-sm text-zinc-500 hover:text-zinc-800">
          ← Alle routes
        </Link>
        <h1 className="mt-1 text-2xl font-semibold">
          {SPORT_ICON[r.sport]} {r.name}
        </h1>
        <p className="text-sm text-zinc-500">
          {SPORT_LABEL[r.sport]} · {km(r.distance_m)}
          {r.elevation_gain_m != null && ` · ↑ ${Math.round(r.elevation_gain_m)} m`}
          {r.activity_id && (
            <>
              {" · "}
              <Link href={`/activiteit/${r.activity_id}`} className="underline">
                oorspronkelijke activiteit
              </Link>
            </>
          )}
        </p>
      </div>
      <RouteActions id={r.id} name={r.name} coords={coords} elevations={r.elevation_m} />
      <RouteMap coords={coords} />
      {r.elevation_m && (
        <LineChart label="Hoogteprofiel" unit="m" x={cumulativeKm(coords)} y={r.elevation_m} color="#0d9488" />
      )}
    </div>
  );
}
