import { CheckCircle2, Target } from "lucide-react";
import type { Milestone } from "@/lib/insights";

/** Behaalde mijlpalen en per soort het volgende doel met voortgang. */
export function Milestones({ items }: { items: Milestone[] }) {
  const done = items.filter((m) => m.achieved);
  const next = items.filter((m) => !m.achieved);
  return (
    <div className="flex flex-col gap-4">
      {next.length > 0 && (
        <div>
          <h3 className="stat-label mb-2">Volgende doelen</h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {next.map((m) => (
              <li key={m.id} className="rounded-xl border border-zinc-200 p-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Target className="size-4 text-zinc-400" aria-hidden="true" />
                  {m.title}
                </div>
                <div
                  className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-100"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(m.progress * 100)}
                  aria-label={m.title}
                >
                  <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.max(2, m.progress * 100)}%` }} />
                </div>
                <p className="mt-1 text-xs text-zinc-500">{Math.round(m.progress * 100)}%</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      {done.length > 0 && (
        <div>
          <h3 className="stat-label mb-2">Behaald</h3>
          <ul className="flex flex-wrap gap-2">
            {done.map((m) => (
              <li key={m.id} title={m.description} className="chip bg-emerald-50 py-1 text-emerald-800">
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                {m.title}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
