import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { listRoutes } from "@/lib/api";
import { SPORT_ICON, SPORT_LABEL, km } from "@/lib/format";

const SOURCE_LABEL = { activity: "uit activiteit", planner: "gepland", generated: "gegenereerd", gpx: "GPX-import" };

export default function RoutesPage() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Routes</h1>
        <Link href="/routes/plannen" className="rounded-md bg-orange-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-orange-700">
          Nieuwe route
        </Link>
      </div>
      <Suspense fallback={<p className="text-zinc-500">Laden…</p>}>
        <RouteList />
      </Suspense>
    </div>
  );
}

async function RouteList() {
  const routes = await listRoutes(await createClient());
  if (!routes.length) {
    return (
      <p className="text-zinc-500">
        Nog geen routes. Open een <Link href="/" className="underline">activiteit</Link> en klik op “Opslaan als route”.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {routes.map((r) => (
        <li key={r.id}>
          <Link
            href={`/routes/${r.id}`}
            className="flex items-center gap-4 rounded-lg border border-zinc-200 bg-white p-4 hover:border-orange-300"
          >
            <span className="text-2xl" title={SPORT_LABEL[r.sport]}>
              {SPORT_ICON[r.sport]}
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{r.name}</div>
              <div className="text-xs text-zinc-500">{SOURCE_LABEL[r.source]}</div>
            </div>
            <div className="grid grid-cols-2 gap-4 text-right text-sm">
              <span>{km(r.distance_m)}</span>
              <span>{r.elevation_gain_m != null ? `↑ ${Math.round(r.elevation_gain_m)} m` : ""}</span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
