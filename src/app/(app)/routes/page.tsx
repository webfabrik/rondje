import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { listRoutes } from "@/lib/api";
import { Plus, Route as RouteIcon } from "lucide-react";
import { km } from "@/lib/format";
import { SportIcon } from "@/components/ui/SportIcon";
import { EmptyState, Loading, PageHeader } from "@/components/ui/PageHeader";

const SOURCE_LABEL = { activity: "uit activiteit", planner: "gepland", generated: "gegenereerd", gpx: "GPX-import" };

export default function RoutesPage() {
  return (
    <div className="flex flex-col">
      <PageHeader
        title="Routes"
        actions={
          <Link href="/routes/plannen" className="btn btn-primary">
            <Plus className="size-4" /> Nieuwe route
          </Link>
        }
      />
      <Suspense fallback={<Loading />}>
        <RouteList />
      </Suspense>
    </div>
  );
}

async function RouteList() {
  const routes = await listRoutes(await createClient());
  if (!routes.length) {
    return (
      <EmptyState icon={<RouteIcon className="size-10" />} title="Nog geen routes">
        Plan een nieuwe route, of open een <Link href="/" className="font-medium text-brand-700 underline">activiteit</Link> en klik
        op “Opslaan als route”.
      </EmptyState>
    );
  }
  return (
    <ul className="flex flex-col gap-2.5">
      {routes.map((r) => (
        <li key={r.id}>
          <Link
            href={`/routes/${r.id}`}
            className="card card-hover flex items-center gap-4 p-4"
          >
            <SportIcon sport={r.sport} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{r.name}</div>
              <div className="text-xs text-zinc-500">{SOURCE_LABEL[r.source]}</div>
            </div>
            <div className="grid grid-cols-2 gap-4 text-right text-sm font-semibold tabular-nums">
              <span>{km(r.distance_m)}</span>
              <span>{r.elevation_gain_m != null ? `↑ ${Math.round(r.elevation_gain_m)} m` : ""}</span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
