import { Suspense } from "react";
import type { Metadata } from "next";
import { RoutePlanner, type PlannerPreset } from "@/components/RoutePlanner";

export const metadata: Metadata = { title: "Route plannen" };

export default function PlanRoutePage(props: PageProps<"/routes/plannen">) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Route plannen</h1>
        <p className="text-sm text-zinc-500">
          Routes over fiets- en looppaden van OpenStreetMap, berekend met BRouter.
        </p>
      </div>
      <Suspense fallback={<p className="text-zinc-500">Laden…</p>}>
        <Planner searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

/** Voorinvullen vanuit een link, bv. vanuit het trainingsplan: ?km=12&sport=run&workout=<id> */
async function Planner({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const km = Number(one(sp.km));
  const sport = one(sp.sport);
  const workout = one(sp.workout);
  const preset: PlannerPreset = {
    km: km >= 1 && km <= 300 ? Math.round(km * 10) / 10 : undefined,
    profile: sport === "run" ? "run" : sport === "ride" ? "road" : undefined,
    workoutId: workout && /^[0-9a-f-]{36}$/i.test(workout) ? workout : undefined,
  };
  return <RoutePlanner preset={preset} />;
}
