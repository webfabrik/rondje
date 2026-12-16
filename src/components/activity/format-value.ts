import { elevation, pace, speed, type Units } from "@/lib/format";
import type { ValueFormat } from "@/lib/activity-view";

export function formatValue(v: number | null | undefined, f: ValueFormat, units: Units): string {
  if (v == null || !Number.isFinite(v)) return "–";
  switch (f) {
    case "pace":
      return pace(v, units).replace(/ \/(km|mi)$/, "");
    case "speed":
      return speed(v, units).replace(/ (km\/u|mph)$/, "");
    case "elev":
      return elevation(v, units).replace(/ (m|ft)$/, "");
    case "dec1":
      return v.toLocaleString("nl-NL", { maximumFractionDigits: 1 });
    default:
      return String(Math.round(v));
  }
}

export function formatX(x: number, kind: "distance" | "time", units: Units): string {
  if (kind === "time") {
    const m = Math.floor(x);
    const h = Math.floor(m / 60);
    return h ? `${h}:${String(m % 60).padStart(2, "0")} u` : `${m} min`;
  }
  return `${x.toLocaleString("nl-NL", { maximumFractionDigits: x < 10 ? 2 : 1 })} ${units === "imperial" ? "mi" : "km"}`;
}
