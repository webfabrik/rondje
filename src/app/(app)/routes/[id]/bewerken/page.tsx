import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getRoute } from "@/lib/api";
import { fromSaved } from "@/lib/route-editor";
import type { PlanProfile } from "@/lib/routing";
import { RouteEditor } from "@/components/route-editor/RouteEditor";

export const metadata: Metadata = { title: "Route bewerken" };

export default function EditRoutePage(props: PageProps<"/routes/[id]/bewerken">) {
  return (
    <Suspense fallback={<p className="p-4 text-zinc-500">Laden…</p>}>
      <Editor params={props.params} />
    </Suspense>
  );
}

async function Editor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await getRoute(await createClient(), id);
  if (!r) notFound();
  const { state, profile } = fromSaved(r.geojson.coordinates, r.elevation_m, r.waypoints);
  const fallback: PlanProfile = r.sport === "run" || r.sport === "walk" || r.sport === "hike" ? "run" : "road";
  return <RouteEditor key={id} initial={{ id, name: r.name, profile: profile ?? fallback, state }} />;
}
