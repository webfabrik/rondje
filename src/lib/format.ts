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

export function km(m?: number | null): string {
  if (m == null) return "–";
  return `${(m / 1000).toLocaleString("nl-NL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km`;
}

export function duration(s?: number | null): string {
  if (s == null) return "–";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.round(s % 60);
  const mm = String(m).padStart(h ? 2 : 1, "0");
  return h ? `${h}:${mm}:${String(sec).padStart(2, "0")}` : `${mm}:${String(sec).padStart(2, "0")}`;
}

/** Tempo in min/km (hardlopen, wandelen) of snelheid in km/u (fietsen). */
export function paceOrSpeed(sport: string, distanceM?: number | null, timeS?: number | null): string {
  if (!distanceM || !timeS) return "–";
  if (sport === "ride") return `${((distanceM / timeS) * 3.6).toLocaleString("nl-NL", { maximumFractionDigits: 1 })} km/u`;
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
