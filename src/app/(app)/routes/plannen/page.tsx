import { Suspense } from "react";
import type { Metadata } from "next";
import { RouteEditor, type EditorInitial } from "@/components/route-editor/RouteEditor";
import { createClient } from "@/lib/supabase/server";
import { lastActivityStart } from "@/lib/planner-api";

export const metadata: Metadata = { title: "Route maken" };

export default function PlanRoutePage(props: PageProps<"/routes/plannen">) {
  return (
    <Suspense fallback={<p className="p-4 text-zinc-500">Laden…</p>}>
      <Planner searchParams={props.searchParams} />
    </Suspense>
  );
}

/** Voorinvullen vanuit een link, bv. vanuit het trainingsplan: ?km=12&sport=run&workout=<id>, of ?voor=activiteit */
async function Planner({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const km = Number(one(sp.km));
  const sport = one(sp.sport);
  const workout = one(sp.workout);
  // ?voor=activiteit: route tekenen voor een handmatige activiteit; na opslaan terug naar dat formulier.
  const forActivity = one(sp.voor) === "activiteit";
  const homeCenter = await lastActivityStart(await createClient()).catch(() => null);
  const initial: EditorInitial = {
    homeCenter,
    loopKm: km >= 1 && km <= 300 ? Math.round(km * 10) / 10 : undefined,
    profile: sport === "run" || sport === "walk" || sport === "hike" ? "run" : sport === "ride" ? "road" : undefined,
    workoutId: workout && /^[0-9a-f-]{36}$/i.test(workout) ? workout : undefined,
    forActivity,
  };
  return <RouteEditor initial={initial} />;
}
