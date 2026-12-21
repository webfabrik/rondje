"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { createClient } from "@/lib/supabase/client";
import { updateMyProfile, type Profile, type Units } from "@/lib/profile-api";
import { heartRateZones } from "@/lib/stats";

function useSave() {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "ok" | string>("idle");
  async function run(fn: () => Promise<void>) {
    setState("busy");
    try {
      await fn();
      setState("ok");
      router.refresh();
      setTimeout(() => setState("idle"), 2000);
    } catch (e) {
      setState(e instanceof Error ? e.message : String(e));
    }
  }
  return { state, run };
}

function SaveButton({ state }: { state: string }) {
  return (
    <div className="flex items-center gap-3">
      <button disabled={state === "busy"} className="btn btn-primary">
        {state === "busy" ? "Opslaan…" : "Opslaan"}
      </button>
      {state === "ok" && (
        <span className="flex items-center gap-1 text-sm text-emerald-700">
          <Check className="size-4" /> Opgeslagen
        </span>
      )}
      {!["idle", "busy", "ok"].includes(state) && <span className="text-sm text-red-700">{state}</span>}
    </div>
  );
}

export function ProfileForm({ profile }: { profile: Profile }) {
  const [name, setName] = useState(profile.display_name ?? "");
  const [units, setUnits] = useState<Units>(profile.units);
  const { state, run } = useSave();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateMyProfile(createClient(), profile.id, { display_name: name.trim() || null, units }));
      }}
      className="flex flex-col gap-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="name">Naam</label>
          <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Je naam" />
        </div>
        <div>
          <label className="label" htmlFor="email">E-mailadres</label>
          <input id="email" className="input bg-zinc-50 text-zinc-500" value={profile.email} disabled />
        </div>
      </div>
      <div>
        <span className="label">Eenheden</span>
        <div className="inline-flex rounded-xl bg-zinc-100 p-1">
          {(
            [
              ["metric", "Kilometers en meters"],
              ["imperial", "Mijlen en feet"],
            ] as const
          ).map(([v, l]) => (
            <button
              type="button"
              key={v}
              onClick={() => setUnits(v)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                units === v ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500 hover:text-zinc-800"
              }`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      <SaveButton state={state} />
    </form>
  );
}

export function HeartRateForm({ profile, estimatedMax }: { profile: Profile; estimatedMax: number | null }) {
  const [maxHr, setMaxHr] = useState(profile.max_heart_rate?.toString() ?? "");
  const [rest, setRest] = useState(profile.resting_heart_rate?.toString() ?? "");
  const [custom, setCustom] = useState(profile.hr_zones != null);
  const effectiveMax = Number(maxHr) || estimatedMax || 190;
  const [bounds, setBounds] = useState<string[]>(
    (profile.hr_zones ?? heartRateZones(effectiveMax).slice(1).map((z) => z.min)).map(String),
  );
  const { state, run } = useSave();
  const zones = heartRateZones(effectiveMax, custom ? bounds.map(Number) : null);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const b = bounds.map(Number);
          if (custom && !b.every((v, i) => v > 0 && (i === 0 || v > b[i - 1]))) throw new Error("Zonegrenzen moeten oplopen");
          await updateMyProfile(createClient(), profile.id, {
            max_heart_rate: maxHr ? Number(maxHr) : null,
            resting_heart_rate: rest ? Number(rest) : null,
            hr_zones: custom ? b : null,
          });
        });
      }}
      className="flex flex-col gap-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="maxhr">Max. hartslag (bpm)</label>
          <input
            id="maxhr"
            type="number"
            min={120}
            max={240}
            className="input"
            value={maxHr}
            onChange={(e) => setMaxHr(e.target.value)}
            placeholder={estimatedMax ? `Geschat: ${estimatedMax}` : "bijv. 190"}
          />
          {!maxHr && estimatedMax && (
            <p className="mt-1 text-xs text-zinc-500">Leeg = hoogste hartslag uit je activiteiten ({estimatedMax} bpm).</p>
          )}
        </div>
        <div>
          <label className="label" htmlFor="rest">Rusthartslag (bpm)</label>
          <input id="rest" type="number" min={30} max={120} className="input" value={rest} onChange={(e) => setRest(e.target.value)} placeholder="bijv. 55" />
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={custom} onChange={(e) => setCustom(e.target.checked)} className="size-4 accent-brand-600" />
        Eigen zonegrenzen gebruiken (anders 60/70/80/90% van je max.)
      </label>

      <ul className="flex flex-col gap-2">
        {zones.map((z, i) => (
          <li key={z.zone} className="flex items-center gap-3 text-sm">
            <span className="grid size-7 place-items-center rounded-lg text-xs font-bold text-white" style={{ background: `var(--color-zone-${z.zone})` }}>
              Z{z.zone}
            </span>
            <span className="w-20 text-zinc-700">{z.name}</span>
            <span className="text-zinc-500 tabular-nums">{z.zone === 1 ? "0" : z.min}</span>
            <span className="text-zinc-400">–</span>
            {i < 4 && custom ? (
              <input
                type="number"
                className="input w-24 py-1.5"
                value={bounds[i]}
                onChange={(e) => setBounds((b) => b.map((v, j) => (j === i ? e.target.value : v)))}
                aria-label={`Bovengrens zone ${z.zone}`}
              />
            ) : (
              <span className="tabular-nums">{z.max ?? "max"}</span>
            )}
          </li>
        ))}
      </ul>
      <SaveButton state={state} />
    </form>
  );
}

export function PasswordForm() {
  const [pw, setPw] = useState("");
  const { state, run } = useSave();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const { error } = await createClient().auth.updateUser({ password: pw });
          if (error) throw error;
          setPw("");
        });
      }}
      className="flex flex-col gap-3 sm:flex-row sm:items-end"
    >
      <div className="flex-1">
        <label className="label" htmlFor="newpw">Nieuw wachtwoord</label>
        <PasswordInput id="newpw" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
      </div>
      <SaveButton state={state} />
    </form>
  );
}
