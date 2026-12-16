import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { activitiesBetween, getPlan, listRouteOptions, listWorkouts } from "@/lib/training-api";
import {
  addDays,
  daysBetween,
  formatDay,
  localDate,
  matchWorkouts,
  routesByFit,
  suggestRoute,
  weekStart,
} from "@/lib/training";
import { SPORT_ICON, SPORT_LABEL, km } from "@/lib/format";
import { AddWorkout, WorkoutRow, type MatchedActivity } from "@/components/WorkoutRow";
import { DeletePlanButton } from "@/components/DeletePlanButton";

export default function PlanPage(props: PageProps<"/trainingsplan/[id]">) {
  return (
    <Suspense fallback={<p className="text-zinc-500">Laden…</p>}>
      <Plan params={props.params} />
    </Suspense>
  );
}

const kmShort = (m: number) => `${Math.round(m / 100) / 10} km`.replace(".", ",");

async function Plan({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createClient();
  const plan = await getPlan(db, id);
  if (!plan) notFound();
  const workouts = await listWorkouts(db, id);
  const today = localDate(new Date().toISOString());

  const first = workouts[0]?.date ?? plan.start_date;
  const last = workouts.at(-1)?.date ?? plan.goal_date ?? plan.start_date;
  const [activities, routeOptions] = await Promise.all([activitiesBetween(db, first, last), listRouteOptions(db)]);
  const routeById = new Map(routeOptions.map((r) => [r.id, r]));
  const matches = matchWorkouts(workouts, activities, plan.sport);

  // per week groeperen
  const weeks = new Map<string, typeof workouts>();
  for (const w of workouts) {
    const k = weekStart(w.date);
    weeks.set(k, [...(weeks.get(k) ?? []), w]);
  }

  const total = workouts.filter((w) => w.kind !== "rest").length;
  const done = workouts.filter((w) => w.done || matches.has(w.id)).length;
  const daysToGo = plan.goal_date ? daysBetween(today, plan.goal_date) : null;
  const thisWeek = weekStart(today);

  return (
    <div className="flex flex-col gap-4">
      <Link href="/trainingsplan" className="text-sm text-zinc-500 hover:text-zinc-900">
        ← Alle plannen
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">
            {SPORT_ICON[plan.sport]} {plan.name}
          </h1>
          <p className="text-sm text-zinc-600">
            {SPORT_LABEL[plan.sport]}
            {plan.goal && plan.goal !== plan.name ? ` · ${plan.goal}` : ""}
            {plan.goal_distance_m != null ? ` · ${km(plan.goal_distance_m)}` : ""}
            {plan.goal_date ? ` · ${formatDay(plan.goal_date)}` : ""}
          </p>
        </div>
        <DeletePlanButton planId={plan.id} />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Trainingen gedaan" value={`${done} / ${total}`} />
        {daysToGo != null && (
          <Stat
            label="Tot het doel"
            value={daysToGo > 0 ? `${daysToGo} dagen` : daysToGo === 0 ? "Vandaag!" : "Voorbij"}
          />
        )}
        <Stat
          label="Gepland deze week"
          value={kmShort((weeks.get(thisWeek) ?? []).reduce((s, w) => s + (w.distance_m ?? 0), 0))}
        />
      </div>
      <p className="text-xs text-zinc-500">
        Een training wordt automatisch afgevinkt als er die dag een {SPORT_LABEL[plan.sport].toLowerCase()}-activiteit
        van Garmin binnenkomt. Je kunt ook zelf afvinken.
      </p>

      {workouts.length === 0 && (
        <p className="text-zinc-500">Nog geen trainingen in dit plan. Voeg ze hieronder toe.</p>
      )}

      {[...weeks.entries()].map(([mon, ws], i) => {
        const planned = ws.reduce((s, w) => s + (w.distance_m ?? 0), 0);
        const actual = ws.reduce((s, w) => s + (matches.get(w.id)?.distance_m ?? 0), 0);
        return (
          <section key={mon} className="flex flex-col gap-2">
            <h2
              className={`flex items-baseline justify-between text-sm font-medium ${mon === thisWeek ? "text-orange-700" : ""}`}
            >
              <span>
                Week {i + 1} · {formatDay(mon)} – {formatDay(addDays(mon, 6))}
                {mon === thisWeek && " · deze week"}
              </span>
              <span className="font-normal text-zinc-500">
                {actual > 0 ? `${kmShort(actual)} van ` : ""}
                {kmShort(planned)}
              </span>
            </h2>
            <ul className="flex flex-col gap-1.5">
              {ws.map((w) => {
                const a = matches.get(w.id);
                const m: MatchedActivity | null = a ? { id: a.id, name: a.name, distance_m: a.distance_m } : null;
                const routes = {
                  sport: plan.sport,
                  linked: w.route_id ? (routeById.get(w.route_id) ?? null) : null,
                  suggestion: suggestRoute(routeOptions, plan.sport, w.distance_m),
                  options: routesByFit(routeOptions, plan.sport, w.distance_m).slice(0, 10),
                };
                return <WorkoutRow key={w.id} workout={w} match={m} today={today} routes={routes} />;
              })}
            </ul>
          </section>
        );
      })}

      <AddWorkout planId={plan.id} defaultDate={today > plan.start_date ? today : plan.start_date} />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-3">
      <div className="text-xs text-zinc-500">{label}</div>
      <div className="text-lg font-semibold">{value}</div>
    </div>
  );
}
