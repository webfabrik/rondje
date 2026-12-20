// Handmatig een activiteit toevoegen (bv. een les in de sportschool): soorten, invoer controleren
// en omzetten naar wat de databasefunctie create_manual_activity verwacht. Geen React, geen Supabase.
import type { Sport } from "./connectors/types";

export interface ManualType {
  /** Sleutel in het formulier. */
  key: string;
  label: string;
  sport: Sport;
  /** Zelfde waarden als Garmin gebruikt, zodat filters en labels overal gelijk zijn. */
  subSport: string | null;
  /** Buiten (route tekenen en hoogtemeters mogelijk). */
  outdoor: boolean;
  /** Afstand meestal zinvol (anders verstopt achter "meer"). */
  distance: boolean;
}

export const MANUAL_TYPES: ManualType[] = [
  { key: "run", label: "Hardlopen", sport: "run", subSport: null, outdoor: true, distance: true },
  { key: "ride", label: "Fietsen", sport: "ride", subSport: null, outdoor: true, distance: true },
  { key: "walk", label: "Wandelen", sport: "walk", subSport: null, outdoor: true, distance: true },
  { key: "hike", label: "Hiken", sport: "hike", subSport: null, outdoor: true, distance: true },
  { key: "swim", label: "Zwemmen", sport: "swim", subSport: null, outdoor: false, distance: true },
  { key: "treadmill", label: "Loopband", sport: "run", subSport: "treadmill_running", outdoor: false, distance: true },
  { key: "indoor_ride", label: "Binnen fietsen", sport: "ride", subSport: "indoor_cycling", outdoor: false, distance: true },
  { key: "strength", label: "Krachttraining", sport: "other", subSport: "strengthTraining", outdoor: false, distance: false },
  { key: "cardio", label: "Cardio / sportschool", sport: "other", subSport: "cardioTraining", outdoor: false, distance: false },
  { key: "elliptical", label: "Crosstrainer", sport: "other", subSport: "elliptical", outdoor: false, distance: true },
  { key: "rowing", label: "Roeien binnen", sport: "other", subSport: "indoorRowing", outdoor: false, distance: true },
  { key: "yoga", label: "Yoga", sport: "other", subSport: "yoga", outdoor: false, distance: false },
  { key: "other", label: "Overig", sport: "other", subSport: null, outdoor: false, distance: false },
];

export const manualType = (key: string) => MANUAL_TYPES.find((t) => t.key === key) ?? MANUAL_TYPES[0];

/** Wat de gebruiker invult (alles als tekst, zoals uit een formulier). */
export interface ManualInput {
  type: string;
  name: string;
  /** jjjj-mm-dd */
  date: string;
  /** uu:mm */
  time: string;
  hours: string;
  minutes: string;
  seconds: string;
  /** Kilometers (komma of punt). */
  distanceKm: string;
  elevationM: string;
  avgHr: string;
  maxHr: string;
  calories: string;
  note: string;
  routeId: string | null;
}

/** Wat naar create_manual_activity(p jsonb) gaat. */
export interface ManualPayload {
  sport: Sport;
  sub_sport: string | null;
  name: string;
  start_time: string;
  timezone: string | null;
  elapsed_time_s: number;
  distance_m: number | null;
  elevation_gain_m: number | null;
  avg_heart_rate: number | null;
  max_heart_rate: number | null;
  calories: number | null;
  note: string | null;
  route_id: string | null;
}

const num = (s: string) => {
  const t = s.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};

/** Duur in seconden uit uren, minuten en seconden (lege velden = 0). */
export function durationSeconds(h: string, m: string, s: string): number {
  const [hh, mm, ss] = [h, m, s].map((v) => num(v) ?? 0);
  if ([hh, mm, ss].some((v) => Number.isNaN(v) || v < 0)) return NaN;
  return Math.round(hh * 3600 + mm * 60 + ss);
}

/** Standaardnaam zoals Garmin die maakt: "Krachttraining" of "Hardlopen 's avonds". */
export function defaultName(type: ManualType, time: string): string {
  const h = Number(time.slice(0, 2));
  if (!Number.isFinite(h) || type.sport === "other" || !type.outdoor) return type.label;
  const deel = h < 6 ? "'s nachts" : h < 12 ? "'s ochtends" : h < 18 ? "'s middags" : "'s avonds";
  return `${type.label} ${deel}`;
}

/**
 * Controleer de invoer en zet hem om. Geeft een foutmelding (Nederlands) of de payload terug.
 * `toIso` zet lokale datum + tijd om naar een tijdstip (in de browser: new Date(`${d}T${t}`)).
 */
export function buildManualPayload(
  input: ManualInput,
  opts: { toIso: (date: string, time: string) => string; timezone?: string | null; now?: Date },
): { error: string } | { payload: ManualPayload } {
  const type = manualType(input.type);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { error: "Kies een datum." };
  if (!/^\d{2}:\d{2}$/.test(input.time)) return { error: "Kies een starttijd." };
  const start = opts.toIso(input.date, input.time);
  if (Number.isNaN(Date.parse(start))) return { error: "Datum of tijd klopt niet." };
  // Alleen de datum controleren: de standaardtijd komt van de server (NL-tijd) en kan iets voor de browser lopen.
  if (opts.now && Date.parse(opts.toIso(input.date, "00:00")) > opts.now.getTime()) return { error: "Die datum ligt in de toekomst." };

  const elapsed = durationSeconds(input.hours, input.minutes, input.seconds);
  if (Number.isNaN(elapsed)) return { error: "De duur klopt niet." };
  if (elapsed <= 0) return { error: "Vul in hoe lang de activiteit duurde." };
  if (elapsed > 7 * 86400) return { error: "Een activiteit kan niet langer dan een week duren." };

  const fields: [string, string, number, number][] = [
    ["afstand", input.distanceKm, 0, 2000],
    ["hoogtemeters", input.elevationM, 0, 20000],
    ["gemiddelde hartslag", input.avgHr, 30, 250],
    ["maximale hartslag", input.maxHr, 30, 250],
    ["calorieën", input.calories, 0, 20000],
  ];
  const values: (number | null)[] = [];
  for (const [label, raw, min, max] of fields) {
    const v = num(raw);
    if (v != null && (Number.isNaN(v) || v < min || v > max)) return { error: `De ${label} klopt niet.` };
    values.push(v);
  }
  const [km, gain, avgHr, maxHr, kcal] = values;
  if (avgHr != null && maxHr != null && maxHr < avgHr) return { error: "De maximale hartslag is lager dan de gemiddelde." };

  const routeId = type.outdoor && input.routeId && /^[0-9a-f-]{36}$/i.test(input.routeId) ? input.routeId : null;
  return {
    payload: {
      sport: type.sport,
      sub_sport: type.subSport,
      name: input.name.trim().slice(0, 200) || defaultName(type, input.time),
      start_time: new Date(start).toISOString(),
      timezone: opts.timezone ?? null,
      elapsed_time_s: elapsed,
      distance_m: km != null && km > 0 ? Math.round(km * 1000) : null,
      elevation_gain_m: type.outdoor && gain != null ? Math.round(gain) : null,
      avg_heart_rate: avgHr != null ? Math.round(avgHr) : null,
      max_heart_rate: maxHr != null ? Math.round(maxHr) : null,
      calories: kcal != null ? Math.round(kcal) : null,
      note: input.note.trim().slice(0, 2000) || null,
      route_id: routeId,
    },
  };
}
