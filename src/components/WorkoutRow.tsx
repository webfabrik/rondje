"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { addWorkouts, deleteWorkout, updateWorkout, type PlannedWorkout } from "@/lib/training-api";
import { KIND_COLOR, KIND_LABEL, formatDay, type WorkoutKind } from "@/lib/training";
import { km } from "@/lib/format";

export interface MatchedActivity {
  id: string;
  name: string | null;
  distance_m: number | null;
}

const input = "rounded-md border border-zinc-300 px-2 py-1 text-sm";

function WorkoutFields({
  initial,
  onSave,
  onCancel,
  saveLabel,
}: {
  initial: { date: string; kind: WorkoutKind; distance_m: number | null; notes: string | null };
  onSave: (v: { date: string; kind: WorkoutKind; title: string; distance_m: number | null; notes: string | null }) => Promise<void>;
  onCancel?: () => void;
  saveLabel: string;
}) {
  const [date, setDate] = useState(initial.date);
  const [kind, setKind] = useState<WorkoutKind>(initial.kind);
  const [dist, setDist] = useState(initial.distance_m != null ? String(initial.distance_m / 1000) : "");
  const [notes, setNotes] = useState(initial.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await onSave({
        date,
        kind,
        title: KIND_LABEL[kind],
        distance_m: dist ? Number(dist.replace(",", ".")) * 1000 : null,
        notes: notes || null,
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <input type="date" required className={input} value={date} onChange={(e) => setDate(e.target.value)} />
      <select className={input} value={kind} onChange={(e) => setKind(e.target.value as WorkoutKind)}>
        {Object.entries(KIND_LABEL).map(([k, l]) => (
          <option key={k} value={k}>
            {l}
          </option>
        ))}
      </select>
      <input className={`${input} w-20`} inputMode="decimal" placeholder="km" value={dist} onChange={(e) => setDist(e.target.value)} />
      <input className={`${input} min-w-40 flex-1`} placeholder="Omschrijving" value={notes} onChange={(e) => setNotes(e.target.value)} />
      <button disabled={busy} className="rounded-md bg-orange-600 px-3 py-1 text-sm font-medium text-white disabled:opacity-50">
        {saveLabel}
      </button>
      {onCancel && (
        <button type="button" onClick={onCancel} className="text-sm text-zinc-600 underline">
          Annuleren
        </button>
      )}
      {err && <p className="w-full text-sm text-red-700">{err}</p>}
    </form>
  );
}

export function WorkoutRow({
  workout: w,
  match,
  today,
}: {
  workout: PlannedWorkout;
  match: MatchedActivity | null;
  today: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const done = w.done || !!match;
  const missed = !done && w.kind !== "rest" && w.date < today;

  async function run(fn: () => Promise<void>) {
    await fn();
    router.refresh();
  }

  if (editing)
    return (
      <li className="rounded-md border border-orange-200 bg-orange-50 p-3">
        <WorkoutFields
          initial={w}
          saveLabel="Opslaan"
          onCancel={() => setEditing(false)}
          onSave={async (v) => {
            await updateWorkout(createClient(), w.id, v);
            setEditing(false);
            router.refresh();
          }}
        />
      </li>
    );

  return (
    <li
      className={`flex flex-wrap items-center gap-3 rounded-md border p-3 text-sm ${
        w.date === today ? "border-orange-400 bg-white" : "border-zinc-200 bg-white"
      } ${done ? "opacity-80" : ""}`}
    >
      <button
        title={match ? "Automatisch gekoppeld aan een activiteit" : done ? "Markeer als niet gedaan" : "Afvinken"}
        disabled={!!match}
        onClick={() => run(() => updateWorkout(createClient(), w.id, { done: !w.done }))}
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
          done ? "border-green-600 bg-green-600 text-white" : missed ? "border-red-300" : "border-zinc-300"
        }`}
      >
        {done ? "✓" : ""}
      </button>
      <span className="w-24 shrink-0 text-zinc-600">{formatDay(w.date)}</span>
      <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-medium ${KIND_COLOR[w.kind]}`}>{KIND_LABEL[w.kind]}</span>
      <span className="w-16 shrink-0 text-right font-medium">{w.distance_m != null ? km(w.distance_m).replace(",00", "") : ""}</span>
      <span className="min-w-0 flex-1 text-zinc-600">
        {w.notes}
        {match && (
          <>
            {" "}
            <Link href={`/activiteit/${match.id}`} className="text-green-700 underline">
              Gedaan: {match.name ?? "activiteit"} ({km(match.distance_m)})
            </Link>
          </>
        )}
        {missed && <span className="ml-1 text-red-700">Gemist</span>}
      </span>
      <span className="flex shrink-0 gap-2 text-xs">
        <button onClick={() => setEditing(true)} className="text-zinc-600 underline">
          Bewerken
        </button>
        <button onClick={() => run(() => deleteWorkout(createClient(), w.id))} className="text-red-700 underline">
          Verwijderen
        </button>
      </span>
    </li>
  );
}

export function AddWorkout({ planId, defaultDate }: { planId: string; defaultDate: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="self-start rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm">
        + Training toevoegen
      </button>
    );
  return (
    <div className="rounded-md border border-orange-200 bg-orange-50 p-3">
      <WorkoutFields
        initial={{ date: defaultDate, kind: "easy", distance_m: null, notes: null }}
        saveLabel="Toevoegen"
        onCancel={() => setOpen(false)}
        onSave={async (v) => {
          await addWorkouts(createClient(), planId, [{ ...v, duration_s: null }]);
          setOpen(false);
          router.refresh();
        }}
      />
    </div>
  );
}
