import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { listPlans, recentActivities } from "@/lib/training-api";
import { SPORT_ICON, km } from "@/lib/format";
import { NewPlanForm } from "@/components/NewPlanForm";
import { fitnessFromHistory, formatDay, localDate } from "@/lib/training";

export default function PlansPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Trainingsplannen</h1>
      <Suspense fallback={<p className="text-zinc-500">Laden…</p>}>
        <Plans />
      </Suspense>
    </div>
  );
}

async function Plans() {
  const db = await createClient();
  const [plans, history] = await Promise.all([listPlans(db), recentActivities(db)]);
  const today = localDate(new Date().toISOString());
  const fitness = { run: fitnessFromHistory(history, "run", today), ride: fitnessFromHistory(history, "ride", today) };
  return (
    <>
      {plans.length === 0 ? (
        <p className="text-zinc-500">Nog geen plannen. Maak hieronder je eerste plan.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {plans.map((p) => (
            <li key={p.id}>
              <Link
                href={`/trainingsplan/${p.id}`}
                className="flex items-center gap-4 rounded-lg border border-zinc-200 bg-white p-4 hover:border-orange-300"
              >
                <span className="text-2xl">{SPORT_ICON[p.sport]}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{p.name}</div>
                  <div className="text-xs text-zinc-500">
                    {p.goal_date ? `Doel op ${formatDay(p.goal_date)}` : `Gestart ${formatDay(p.start_date)}`}
                  </div>
                </div>
                {p.goal_distance_m != null && <span className="text-sm">{km(p.goal_distance_m)}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <NewPlanForm today={today} fitness={fitness} />
    </>
  );
}
