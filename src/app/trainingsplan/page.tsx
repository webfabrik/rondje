import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { listPlans, recentActivities } from "@/lib/training-api";
import { km } from "@/lib/format";
import { SportIcon } from "@/components/ui/SportIcon";
import { Loading, PageHeader } from "@/components/ui/PageHeader";
import { NewPlanForm } from "@/components/NewPlanForm";
import { fitnessFromHistory, formatDay, localDate } from "@/lib/training";

export default function PlansPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Trainingsplan" subtitle="Schema's op basis van je eigen activiteiten" />
      <Suspense fallback={<Loading />}>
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
                className="card card-hover flex items-center gap-4 p-4"
              >
                <SportIcon sport={p.sport} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{p.name}</div>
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
