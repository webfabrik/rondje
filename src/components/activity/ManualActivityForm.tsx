"use client";
// Formulier om handmatig een activiteit toe te voegen, met optioneel een opgeslagen of nieuw getekende route.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PenLine } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { createManualActivity } from "@/lib/api";
import { MANUAL_TYPES, buildManualPayload, defaultName, manualType, type ManualInput } from "@/lib/manual-activity";
import { SportIcon } from "@/components/ui/SportIcon";

interface RouteOption {
  id: string;
  name: string;
  distance_m: number | null;
  elevation_gain_m: number | null;
}

/** Ingevuld formulier bewaren terwijl je in de routebouwer een route tekent. */
const DRAFT_KEY = "rondje.handmatige-activiteit";

const kmText = (m: number | null) =>
  m == null ? "" : (m / 1000).toLocaleString("nl-NL", { maximumFractionDigits: 1 });

export function ManualActivityForm({
  routes,
  initialRouteId,
  today,
  time,
}: {
  routes: RouteOption[];
  initialRouteId: string | null;
  today: string;
  time: string;
}) {
  const router = useRouter();
  const [v, setV] = useState<ManualInput>({
    type: "run",
    name: "",
    date: today,
    time,
    hours: "",
    minutes: "",
    seconds: "",
    distanceKm: "",
    elevationM: "",
    avgHr: "",
    maxHr: "",
    calories: "",
    note: "",
    routeId: initialRouteId,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Terug uit de routebouwer: eerder ingevulde velden terugzetten, met de nieuwe route.
  useEffect(() => {
    if (!initialRouteId) return;
    const raw = window.sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return;
    window.sessionStorage.removeItem(DRAFT_KEY);
    try {
      const draft = JSON.parse(raw) as Partial<ManualInput>;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- eenmalig herstellen uit sessionStorage (bestaat niet op de server)
      setV((cur) => ({ ...cur, ...draft, routeId: initialRouteId }));
    } catch {
      // kapotte draft: negeren
    }
  }, [initialRouteId]);

  const type = manualType(v.type);
  const route = type.outdoor ? (routes.find((r) => r.id === v.routeId) ?? null) : null;
  const set = <K extends keyof ManualInput>(k: K) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setV((cur) => ({ ...cur, [k]: e.target.value }));

  function drawRoute() {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(v));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = buildManualPayload(v, {
      toIso: (d, t) => new Date(`${d}T${t}`).toISOString(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      now: new Date(),
    });
    if ("error" in res) return setError(res.error);
    setBusy(true);
    setError(null);
    try {
      const id = await createManualActivity(createClient(), res.payload);
      window.sessionStorage.removeItem(DRAFT_KEY);
      router.push(`/activiteit/${id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" aria-label="Activiteit toevoegen">
      <fieldset className="card p-4 md:p-5">
        <legend className="sr-only">Soort activiteit</legend>
        <p className="section-title mb-3">Wat heb je gedaan?</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {MANUAL_TYPES.map((t) => {
            const on = t.key === v.type;
            return (
              <label
                key={t.key}
                className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-sm font-medium transition ${
                  on ? "border-brand-400 bg-brand-50 text-zinc-900" : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300"
                }`}
              >
                <input type="radio" name="type" value={t.key} checked={on} onChange={set("type")} className="sr-only" />
                <SportIcon sport={t.sport} size="sm" />
                {t.label}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="card grid gap-4 p-4 sm:grid-cols-2 md:p-5">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="m-name">Naam</label>
          <input id="m-name" className="input" value={v.name} onChange={set("name")} placeholder={defaultName(type, v.time)} maxLength={200} />
        </div>
        <div>
          <label className="label" htmlFor="m-date">Datum</label>
          <input id="m-date" type="date" className="input" value={v.date} onChange={set("date")} max={today} required />
        </div>
        <div>
          <label className="label" htmlFor="m-time">Starttijd</label>
          <input id="m-time" type="time" className="input" value={v.time} onChange={set("time")} required />
        </div>
        <fieldset className="sm:col-span-2">
          <legend className="label">Duur</legend>
          <div className="flex items-center gap-2">
            {(
              [
                ["hours", "uur", 99],
                ["minutes", "min", 59],
                ["seconds", "sec", 59],
              ] as const
            ).map(([k, unit, max]) => (
              <label key={k} className="flex items-center gap-1.5 text-sm text-zinc-600">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={max}
                  className="input w-20 tabular-nums"
                  value={v[k]}
                  onChange={set(k)}
                  placeholder="0"
                  aria-label={unit === "uur" ? "Uren" : unit === "min" ? "Minuten" : "Seconden"}
                />
                {unit}
              </label>
            ))}
          </div>
        </fieldset>
        {(type.distance || route) && (
          <div>
            <label className="label" htmlFor="m-dist">Afstand (km)</label>
            <input
              id="m-dist"
              className="input tabular-nums"
              inputMode="decimal"
              value={v.distanceKm}
              onChange={set("distanceKm")}
              placeholder={route ? kmText(route.distance_m) : "bv. 5,2"}
            />
          </div>
        )}
        {type.outdoor && (
          <div>
            <label className="label" htmlFor="m-ele">Hoogtemeters</label>
            <input
              id="m-ele"
              className="input tabular-nums"
              inputMode="numeric"
              value={v.elevationM}
              onChange={set("elevationM")}
              placeholder={route?.elevation_gain_m != null ? String(Math.round(route.elevation_gain_m)) : "optioneel"}
            />
          </div>
        )}
        <div>
          <label className="label" htmlFor="m-avghr">Gem. hartslag</label>
          <input id="m-avghr" className="input tabular-nums" inputMode="numeric" value={v.avgHr} onChange={set("avgHr")} placeholder="optioneel" />
        </div>
        <div>
          <label className="label" htmlFor="m-maxhr">Max. hartslag</label>
          <input id="m-maxhr" className="input tabular-nums" inputMode="numeric" value={v.maxHr} onChange={set("maxHr")} placeholder="optioneel" />
        </div>
        <div>
          <label className="label" htmlFor="m-kcal">Calorieën</label>
          <input id="m-kcal" className="input tabular-nums" inputMode="numeric" value={v.calories} onChange={set("calories")} placeholder="optioneel" />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="m-note">Notitie</label>
          <textarea
            id="m-note"
            className="input min-h-20"
            value={v.note}
            onChange={set("note")}
            maxLength={2000}
            placeholder="Bv. welke oefeningen of les"
          />
        </div>
      </div>

      {type.outdoor && (
        <div className="card flex flex-col gap-3 p-4 md:p-5">
          <div>
            <p className="section-title">Route</p>
            <p className="mt-0.5 text-sm text-zinc-500">
              Optioneel. Laat je afstand en hoogtemeters leeg, dan komen ze van de route.
            </p>
          </div>
          {routes.length > 0 && (
            <div>
              <label className="label" htmlFor="m-route">Opgeslagen route</label>
              <select
                id="m-route"
                className="input"
                value={v.routeId ?? ""}
                onChange={(e) => setV((cur) => ({ ...cur, routeId: e.target.value || null }))}
              >
                <option value="">Geen route</option>
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                    {r.distance_m != null ? ` · ${kmText(r.distance_m)} km` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}
          <Link
            href={`/routes/plannen?voor=activiteit&sport=${type.sport}`}
            onClick={drawRoute}
            className="btn btn-secondary self-start"
          >
            <PenLine className="size-4" aria-hidden="true" /> {route ? "Andere route tekenen" : "Route tekenen"}
          </Link>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-2">
        <Link href="/" className="btn btn-ghost">
          Annuleren
        </Link>
        <button type="submit" disabled={busy} className="btn btn-primary">
          {busy ? "Opslaan…" : "Activiteit opslaan"}
        </button>
      </div>
    </form>
  );
}
