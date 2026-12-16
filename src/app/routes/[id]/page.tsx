import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getRoute } from "@/lib/api";
import { SPORT_ICON, SPORT_LABEL, km } from "@/lib/format";
import { RouteActions } from "@/components/RouteActions";
import { RouteView } from "@/components/route-editor/RouteView";
import { isPlanProfile } from "@/lib/routing";

export default function RoutePage(props: PageProps<"/routes/[id]">) {
  return (
    <Suspense fallback={<p className="text-zinc-500">Laden…</p>}>
      <Route params={props.params} />
    </Suspense>
  );
}

async function Route({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await getRoute(await createClient(), id);
  if (!r) notFound();
  const coords = r.geojson.coordinates;
  const savedProfile = (r.waypoints as { profile?: unknown } | null)?.profile;
  const profile = isPlanProfile(savedProfile) ? savedProfile : r.sport === "run" ? "run" : "road";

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
      <RouteView coords={coords} elevations={r.elevation_m} saved={r.waypoints} profile={profile} />
    </div>
  );
}
