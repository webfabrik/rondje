"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { createPlan } from "@/lib/training-api";
import { formatDay, generatePlan, suggestGoalDate, suggestedSessions, type Fitness, type PlanSport } from "@/lib/training";
import { km } from "@/lib/format";

const PRESETS: Record<PlanSport, { label: string; km: number }[]> = {
  run: [
    { label: "5 km", km: 5 },
    { label: "10 km", km: 10 },
    { label: "Halve marathon", km: 21.1 },
    { label: "Marathon", km: 42.2 },
  ],
  ride: [
    { label: "100 km", km: 100 },
    { label: "150 km", km: 150 },
    { label: "200 km", km: 200 },
  ],
};

export function NewPlanForm({ today, fitness }: { today: string; fitness: Record<PlanSport, Fitness> }) {
  const router = useRouter();
  const [sport, setSport] = useState<PlanSport>("run");
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("");
  const [goalKm, setGoalKm] = useState("10");
  const [goalDate, setGoalDate] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [fill, setFill] = useState(true);
  const [sessions, setSessions] = useState<3 | 4>(suggestedSessions(fitness.run));
  const [useHistory, setUseHistory] = useState(true);
  const f = fitness[sport];
  const hasHistory = f.count >= 3;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const current = useHistory && hasHistory ? f : null;
  const goalDistanceM = goalKm ? Number(goalKm.replace(",", ".")) * 1000 : null;
  // Geen doeldatum: richtdatum op basis van afstand en huidige vorm. Een opgegeven datum is leidend.
  const suggestedDate =
    !goalDate && goalDistanceM && goalDistanceM > 0 && startDate
      ? suggestGoalDate({ sport, goalDistanceM, startDate, current })
      : null;
  const effectiveDate = goalDate || suggestedDate;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const workouts =
        fill && effectiveDate && goalDistanceM
          ? generatePlan({ sport, goalDistanceM, goalDate: effectiveDate, startDate, sessionsPerWeek: sessions, current })
          : [];
      const id = await createPlan(
        createClient(),
        {
          name: name || goal || "Mijn trainingsplan",
          sport,
          goal: goal || null,
          goal_distance_m: goalDistanceM,
          goal_date: effectiveDate || null,
          start_date: startDate,
        },
        workouts,
      );
      router.push(`/trainingsplan/${id}`);
    } catch (e) {
      setMsg(`Fout: ${e instanceof Error ? e.message : e}`);
      setBusy(false);
    }
  }

  const input = "rounded-md border border-zinc-300 px-3 py-2 text-sm";
  return (
    <form onSubmit={submit} className="grid gap-3 rounded-lg border border-zinc-200 bg-white p-5 sm:grid-cols-2">
      <h2 className="text-lg font-medium sm:col-span-2">Nieuw plan</h2>
      <label className="flex flex-col gap-1 text-sm">
        Sport
        <select
          className={input}
          value={sport}
          onChange={(e) => {
            const s = e.target.value as PlanSport;
            setSport(s);
            setGoalKm(String(PRESETS[s][s === "run" ? 1 : 0].km));
            setSessions(suggestedSessions(fitness[s]));
          }}
        >
          <option value="run">🏃 Hardlopen</option>
          <option value="ride">🚴 Fietsen</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Doel of evenement
        <input
          className={input}
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="bv. Halve van Utrecht"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Doelafstand (km)
        <input className={input} inputMode="decimal" value={goalKm} onChange={(e) => setGoalKm(e.target.value)} />
        <span className="flex flex-wrap gap-1">
          {PRESETS[sport].map((p) => (
            <button
              type="button"
              key={p.label}
              onClick={() => setGoalKm(String(p.km))}
              className="rounded border border-zinc-200 px-2 py-0.5 text-xs hover:border-brand-300"
            >
              {p.label}
            </button>
          ))}
        </span>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Doeldatum (optioneel)
        <input type="date" className={input} value={goalDate} onChange={(e) => setGoalDate(e.target.value)} />
        {suggestedDate && (
          <span className="text-xs text-zinc-500">
            Leeg gelaten: richtdatum {formatDay(suggestedDate)}, op basis van de afstand en je vorm.
          </span>
        )}
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Start op
        <input
          type="date"
          required
          className={input}
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Naam van het plan (optioneel)
        <input
          className={input}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="wordt anders je doel"
        />
      </label>
      <div className="flex flex-col gap-2 text-sm sm:col-span-2">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={fill} onChange={(e) => setFill(e.target.checked)} />
          Stel een schema voor (opbouw naar je doelafstand op de doeldatum, daarna zelf aan te passen)
        </label>
        {fill && (
          <div className="ml-6 rounded-md bg-zinc-50 p-3 text-xs text-zinc-700">
            {hasHistory ? (
              <>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={useHistory} onChange={(e) => setUseHistory(e.target.checked)} />
                  Baseer het op mijn activiteiten
                </label>
                <p className="mt-1">
                  Laatste weken: gemiddeld {km(f.weeklyDistanceM)} per week,{" "}
                  {f.sessionsPerWeek.toLocaleString("nl-NL", { maximumFractionDigits: 1 })} keer per week, langste{" "}
                  {km(f.longestM)}. Het schema begint bij je langste training van nu en bouwt hoogstens zo’n 10% per
                  week op.
                </p>
              </>
            ) : (
              <p>
                Te weinig {sport === "run" ? "loop" : "fiets"}activiteiten in de laatste 8 weken om je vorm te bepalen,
                dus het schema begint met standaardwaarden.
              </p>
            )}
          </div>
        )}
        {fill && (
          <label className="flex items-center gap-2 pl-6">
            Trainingen per week
            <select className={input} value={sessions} onChange={(e) => setSessions(Number(e.target.value) as 3 | 4)}>
              <option value={3}>3</option>
              <option value={4}>4</option>
            </select>
          </label>
        )}
      </div>
      <div className="sm:col-span-2">
        <button
          disabled={busy}
          className="rounded-md bg-brand-400 px-4 py-2 text-sm font-medium text-zinc-900 disabled:opacity-50"
        >
          {busy ? "Bezig…" : "Plan maken"}
        </button>
        {msg && <p className="mt-2 text-sm text-red-700">{msg}</p>}
      </div>
    </form>
  );
}
