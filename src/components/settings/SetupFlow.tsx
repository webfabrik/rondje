"use client";
import { useState } from "react";
import { GarminKeyForm } from "@/components/GarminKeyForm";
import { GarminSteps } from "@/components/settings/GarminSteps";
import { SETUP_DONE } from "@/lib/account-setup";
import { createClient } from "@/lib/supabase/client";
import { updateMyProfile, type Units } from "@/lib/profile-api";

type Source = "garmin" | "geen";

function Choice({ checked, onSelect, title, text }: { checked: boolean; onSelect: () => void; title: string; text: string }) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
        checked ? "border-brand-400 bg-brand-50" : "border-zinc-200 hover:border-zinc-300"
      }`}
    >
      <input type="radio" name="bron" checked={checked} onChange={onSelect} className="mt-1 accent-brand-600" />
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-sm text-zinc-500">{text}</span>
      </span>
    </label>
  );
}

/** Eerste keer ingelogd: 1. bron kiezen, 2. optionele gegevens. Alles kan later ook bij Instellingen. */
export function SetupFlow({ profileId, garminConnected }: { profileId: string; garminConnected: boolean }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [source, setSource] = useState<Source | null>(garminConnected ? "garmin" : null);
  const [name, setName] = useState("");
  const [units, setUnits] = useState<Units>("metric");
  const [maxHr, setMaxHr] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function finish(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(false);
    const db = createClient();
    try {
      await updateMyProfile(db, profileId, {
        display_name: name.trim() || null,
        units,
        max_heart_rate: maxHr ? Number(maxHr) : null,
      });
      const { error } = await db.auth.updateUser({ data: { [SETUP_DONE]: true } });
      if (error) throw error;
    } catch {
      setError(true);
      setBusy(false);
      return;
    }
    // Volledige paginalading, zodat de app-schil met menu meteen met je nieuwe profiel laadt.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- bewust een volledige lading
    window.location.href = "/";
  }

  return (
    <div className="card p-6">
      <p className="stat-label mb-1">Stap {step} van 2</p>
      {step === 1 ? (
        <>
          <h1 className="text-lg font-bold tracking-tight">Waar komen je activiteiten vandaan?</h1>
          <p className="mb-4 text-sm text-zinc-500">Rondje haalt ze daarna automatisch op.</p>
          <div className="flex flex-col gap-2">
            <Choice
              checked={source === "garmin"}
              onSelect={() => setSource("garmin")}
              title="Garmin Connect"
              text="Voor Garmin-horloges en fietscomputers."
            />
            {source === "garmin" &&
              (garminConnected ? (
                <p className="px-1 py-2 text-sm text-emerald-700">Garmin is gekoppeld.</p>
              ) : (
                <div className="px-1 pb-2">
                  <GarminSteps />
                  <GarminKeyForm connectionId={null} />
                </div>
              ))}
            <Choice
              checked={source === "geen"}
              onSelect={() => setSource("geen")}
              title="Nog geen koppeling"
              text="Routes plannen en activiteiten met de hand toevoegen kan altijd. Meer bronnen volgen."
            />
          </div>
          <button type="button" onClick={() => setStep(2)} disabled={!source}
            className={`btn mt-5 w-full py-2.5 ${source === "garmin" && !garminConnected ? "btn-secondary" : "btn-primary"}`}
          >
            {source === "garmin" && !garminConnected ? "Later koppelen" : "Verder"}
          </button>
        </>
      ) : (
        <form onSubmit={finish} className="flex flex-col gap-4">
          <div>
            <h1 className="text-lg font-bold tracking-tight">Iets over jou</h1>
            <p className="text-sm text-zinc-500">Niets is verplicht; je kunt het later aanvullen bij Instellingen.</p>
          </div>
          <div>
            <label className="label" htmlFor="name">Naam</label>
            <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={100} />
          </div>
          <div>
            <label className="label" htmlFor="units">Eenheden</label>
            <select id="units" className="input" value={units} onChange={(e) => setUnits(e.target.value as Units)}>
              <option value="metric">Kilometers en meters</option>
              <option value="imperial">Mijlen en feet</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="maxhr">Max. hartslag (bpm)</label>
            <input
              id="maxhr"
              type="number"
              inputMode="numeric"
              min={120}
              max={240}
              className="input"
              value={maxHr}
              onChange={(e) => setMaxHr(e.target.value)}
              placeholder="Leeg = geschat uit je activiteiten"
            />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setStep(1)} className="btn btn-secondary py-2.5">Terug</button>
            <button disabled={busy} className="btn btn-primary flex-1 py-2.5">{busy ? "Bezig…" : "Klaar"}</button>
          </div>
          {error && <p className="text-sm text-red-700" role="alert">Opslaan is niet gelukt. Probeer het opnieuw.</p>}
        </form>
      )}
    </div>
  );
}
