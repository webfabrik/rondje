// Opmaak-hulpjes (ook bruikbaar in de latere app).
import type { Sport } from "./connectors/types";

export const SPORT_LABEL: Record<Sport, string> = {
  run: "Hardlopen",
  ride: "Fietsen",
  walk: "Wandelen",
  hike: "Hiken",
  swim: "Zwemmen",
  other: "Overig",
};
export const SPORT_ICON: Record<Sport, string> = {
  run: "🏃",
  ride: "🚴",
  walk: "🚶",
  hike: "🥾",
  swim: "🏊",
  other: "⏱️",
};

export type Units = "metric" | "imperial";
const MI = 1609.344;
const FT = 0.3048;

const nl = (v: number, digits = 2, min = digits) =>
  v.toLocaleString("nl-NL", { minimumFractionDigits: min, maximumFractionDigits: digits });

/** Afstand in km (of mijl bij imperial). */
export function km(m?: number | null, units: Units = "metric"): string {
  if (m == null) return "–";
  return units === "imperial" ? `${nl(m / MI)} mi` : `${nl(m / 1000)} km`;
}

/** Afstand zonder eenheid, bv. voor grote statistiekcijfers. */
export function distanceValue(m: number, units: Units = "metric", digits = 2): string {
  return nl(units === "imperial" ? m / MI : m / 1000, digits);
}
export const distanceUnit = (units: Units = "metric") => (units === "imperial" ? "mi" : "km");

/** Hoogte in meters (of feet). */
export function elevation(m?: number | null, units: Units = "metric"): string {
  if (m == null) return "–";
  return units === "imperial" ? `${Math.round(m / FT).toLocaleString("nl-NL")} ft` : `${Math.round(m).toLocaleString("nl-NL")} m`;
}

/** Snelheid in km/u (of mph) uit m/s. */
export function speed(mps?: number | null, units: Units = "metric"): string {
  if (mps == null || !isFinite(mps)) return "–";
  return units === "imperial" ? `${nl(mps * 2.236936, 1)} mph` : `${nl(mps * 3.6, 1)} km/u`;
}

/** Tempo in min/km (of min/mi) uit m/s. */
export function pace(mps?: number | null, units: Units = "metric"): string {
  if (!mps || !isFinite(mps) || mps <= 0) return "–";
  const per = units === "imperial" ? MI : 1000;
  return `${duration(per / mps)} /${distanceUnit(units)}`;
}

/** Tempo voor lopen/wandelen, snelheid voor fietsen en de rest. */
export const usesPace = (sport: string) => sport === "run" || sport === "walk" || sport === "hike";

export function duration(s?: number | null): string {
  if (s == null) return "–";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.round(s % 60);
  const mm = String(m).padStart(h ? 2 : 1, "0");
  return h ? `${h}:${mm}:${String(sec).padStart(2, "0")}` : `${mm}:${String(sec).padStart(2, "0")}`;
}

/** Tempo in min/km (hardlopen, wandelen) of snelheid in km/u (fietsen). */
export function paceOrSpeed(sport: string, distanceM?: number | null, timeS?: number | null, units: Units = "metric"): string {
  if (!distanceM || !timeS) return "–";
  if (sport === "ride" && units === "metric") return `${((distanceM / timeS) * 3.6).toLocaleString("nl-NL", { maximumFractionDigits: 1 })} km/u`;
  if (sport === "ride") return speed(distanceM / timeS, units);
  if (units === "imperial") return pace(distanceM / timeS, units);
  const secPerKm = timeS / (distanceM / 1000);
  return `${duration(secPerKm)} /km`;
}

export function paceLabel(sport: string): string {
  return sport === "ride" ? "Gem. snelheid" : "Gem. tempo";
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("nl-NL", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Amsterdam",
  });
}

export function dateLong(iso: string): string {
  return new Date(iso).toLocaleString("nl-NL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Amsterdam",
  });
}

/** "september 2026" */
export function monthYear(iso: string): string {
  return new Date(iso).toLocaleString("nl-NL", { month: "long", year: "numeric", timeZone: "Europe/Amsterdam" });
}

/** "Vandaag", "Gisteren" of een korte datum. */
export function relativeDay(iso: string, now = new Date()): string {
  const f = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Europe/Amsterdam" });
  const day = f(new Date(iso));
  if (day === f(now)) return "Vandaag";
  if (day === f(new Date(now.getTime() - 86400000))) return "Gisteren";
  return new Date(iso).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Amsterdam" });
}

export function timeOfDay(iso: string): string {
  return new Date(iso).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" });
}

/** Leesbare duur zonder seconden bij lange tijden: "2u 14m", "45m 10s". */
export function durationShort(s?: number | null): string {
  if (s == null) return "–";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.round(s % 60);
  if (h) return `${h}u ${String(m).padStart(2, "0")}m`;
  return `${m}m ${String(sec).padStart(2, "0")}s`;
}

/** Naam van de bron van een activiteit (providers.id), zoals de site die toont. */
const PROVIDER_LABEL: Record<string, string> = { garmin: "Garmin", polar: "Polar", wahoo: "Wahoo", strava: "Strava", manual: "Handmatig" };

export function providerLabel(id: string): string {
  return PROVIDER_LABEL[id] ?? id;
}
