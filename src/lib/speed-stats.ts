// Cijfers voor Inzichten: verdeling van gemiddelde snelheid (fiets) of tempo (lopen), per jaar en de snelste.
// Pure logica zonder React of Supabase (ook bruikbaar in de latere app en in tests).
import type { Sport } from "./connectors/types.ts";
import { duration, usesPace, type Units } from "./format.ts";

const MI = 1609.344;

export interface NumberActivity {
  id: string;
  name: string | null;
  sport: Sport;
  start_time: string;
  distance_m: number | null;
  moving_time_s: number | null;
  elapsed_time_s: number | null;
  avg_speed_mps: number | null;
  elevation_gain_m: number | null;
}

/**
 * Gemiddelde snelheid in m/s: afstand / bewegingstijd, anders de snelheid van de bron.
 * Dezelfde volgorde als `activity_speed()` in de database (filter op snelheid in de lijst).
 */
export function activitySpeed(a: Pick<NumberActivity, "distance_m" | "moving_time_s" | "avg_speed_mps">): number | null {
  if (a.distance_m && a.moving_time_s) return a.distance_m / a.moving_time_s;
  return a.avg_speed_mps && a.avg_speed_mps > 0 ? a.avg_speed_mps : null;
}

/** Bovengrens (m/s) waarboven we een snelheid als meetfout zien (auto, trein, GPS-sprong). */
const MAX_MPS: Partial<Record<Sport, number>> = { run: 7, walk: 3.5, hike: 3.5, ride: 20, swim: 3 };

/** Activiteiten die meetellen voor snelheid: genoeg afstand en tijd, en een geloofwaardige snelheid. */
export function speedSample(acts: NumberActivity[], sport: Sport): { a: NumberActivity; mps: number }[] {
  const minDistance = sport === "swim" ? 100 : sport === "ride" ? 2000 : 500;
  const out: { a: NumberActivity; mps: number }[] = [];
  for (const a of acts) {
    if (a.sport !== sport || (a.distance_m ?? 0) < minDistance) continue;
    const mps = activitySpeed(a);
    if (!mps || mps > (MAX_MPS[sport] ?? 25)) continue;
    out.push({ a, mps });
  }
  return out;
}

/** Snelheid in de eenheid die je ziet: km/u of mph, of tempo in seconden per km of mijl. */
export function displaySpeed(mps: number, sport: Sport, units: Units = "metric"): number {
  if (usesPace(sport)) return (units === "imperial" ? MI : 1000) / mps;
  return units === "imperial" ? mps * 2.236936 : mps * 3.6;
}

/** Omgekeerde van displaySpeed. */
export function fromDisplay(v: number, sport: Sport, units: Units = "metric"): number {
  if (usesPace(sport)) return (units === "imperial" ? MI : 1000) / v;
  return units === "imperial" ? v / 2.236936 : v / 3.6;
}

/** "27,5" voor snelheid, "5:15" voor tempo. */
export function displayLabel(v: number, sport: Sport): string {
  if (usesPace(sport)) return duration(Math.round(v));
  return v.toLocaleString("nl-NL", { maximumFractionDigits: 1 });
}

export function speedUnit(sport: Sport, units: Units = "metric"): string {
  if (usesPace(sport)) return units === "imperial" ? "/mi" : "/km";
  return units === "imperial" ? "mph" : "km/u";
}

export interface SpeedBin {
  /** Grenzen in de getoonde eenheid; undefined = open (alles daaronder/daarboven). */
  from?: number;
  to?: number;
  label: string;
  count: number;
  /** Snelheidsgrenzen in km/u voor het filter in de lijst (min inclusief, max exclusief). */
  minKmh?: number;
  maxKmh?: number;
}

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  return quantile([...values].sort((a, b) => a - b), 0.5);
}

/**
 * Verdeling in staafjes van een mooie breedte (2,5 km/u, 15 s/km, ...). De buitenste staafjes zijn open,
 * zodat uitschieters de schaal niet oprekken. Tempo loopt van snel naar langzaam.
 */
export function speedBins(speeds: number[], sport: Sport, units: Units = "metric", target = 8): SpeedBin[] {
  if (!speeds.length) return [];
  const values = speeds.map((s) => displaySpeed(s, sport, units)).sort((a, b) => a - b);
  const lo0 = quantile(values, 0.05);
  const hi0 = quantile(values, 0.95);
  const steps = usesPace(sport) ? [5, 10, 15, 20, 30, 60, 120, 300] : [0.5, 1, 2, 2.5, 5, 10];
  const step = steps.find((s) => (hi0 - lo0) / s <= target) ?? steps[steps.length - 1];
  const lo = Math.floor(lo0 / step) * step;
  const hi = Math.max(lo + step, Math.ceil(hi0 / step) * step);
  const edges: number[] = [];
  for (let e = lo; e <= hi + 1e-9; e += step) edges.push(Math.round(e * 100) / 100);

  const bins: SpeedBin[] = [];
  const add = (from: number | undefined, to: number | undefined) => {
    const label =
      from === undefined
        ? `< ${displayLabel(to!, sport)}`
        : to === undefined
          ? `${displayLabel(from, sport)}+`
          : `${displayLabel(from, sport)}–${displayLabel(to, sport)}`;
    bins.push({ from, to, label, count: 0, ...kmhRange(from, to, sport, units) });
  };
  if (values[0] < edges[0]) add(undefined, edges[0]);
  for (let i = 0; i + 1 < edges.length; i++) add(edges[i], edges[i + 1]);
  if (values[values.length - 1] >= edges[edges.length - 1]) add(edges[edges.length - 1], undefined);

  for (const v of values) {
    const bin = bins.find((b) => (b.from === undefined || v >= b.from) && (b.to === undefined || v < b.to));
    if (bin) bin.count++;
  }
  return bins;
}

/** Grenzen van een staafje (getoonde eenheid) als km/u-bereik voor het filter. */
function kmhRange(from: number | undefined, to: number | undefined, sport: Sport, units: Units) {
  const kmh = (v: number) => Math.round(fromDisplay(v, sport, units) * 3.6 * 100) / 100;
  if (usesPace(sport)) {
    // Tempo omgekeerd: een lager tempo (minder s/km) is sneller.
    return { minKmh: to === undefined ? undefined : kmh(to), maxKmh: from === undefined ? undefined : kmh(from) };
  }
  return { minKmh: from === undefined ? undefined : kmh(from), maxKmh: to === undefined ? undefined : kmh(to) };
}

export interface YearRow {
  year: number;
  activities: number;
  distance_m: number;
  /** Mediaan van de gemiddelde snelheid, m/s. */
  medianMps: number | null;
  bestMps: number | null;
  longest_m: number;
}

/** Per jaar (nieuwste eerst): aantal, afstand, typische en hoogste gemiddelde snelheid, langste. */
export function yearRows(acts: NumberActivity[], sport: Sport): YearRow[] {
  const speeds = new Map(speedSample(acts, sport).map(({ a, mps }) => [a.id, mps]));
  const years = new Map<number, { row: YearRow; speeds: number[] }>();
  for (const a of acts) {
    if (a.sport !== sport) continue;
    const year = yearOf(a.start_time);
    let y = years.get(year);
    if (!y) {
      y = { row: { year, activities: 0, distance_m: 0, medianMps: null, bestMps: null, longest_m: 0 }, speeds: [] };
      years.set(year, y);
    }
    y.row.activities++;
    y.row.distance_m += a.distance_m ?? 0;
    y.row.longest_m = Math.max(y.row.longest_m, a.distance_m ?? 0);
    const s = speeds.get(a.id);
    if (s) y.speeds.push(s);
  }
  return [...years.values()]
    .map(({ row, speeds }) => ({ ...row, medianMps: median(speeds), bestMps: speeds.length ? Math.max(...speeds) : null }))
    .sort((a, b) => b.year - a.year);
}

/** Minimale afstand om mee te doen in "snelste": korte stukjes zijn niet eerlijk te vergelijken. */
export function fastestMinDistance(sport: Sport): number {
  return sport === "ride" ? 20000 : sport === "swim" ? 400 : sport === "run" ? 5000 : 3000;
}

/** Snelste activiteiten (hoogste gemiddelde snelheid) vanaf een minimale afstand. */
export function fastest(acts: NumberActivity[], sport: Sport, n = 5): { a: NumberActivity; mps: number }[] {
  const min = fastestMinDistance(sport);
  return speedSample(acts, sport)
    .filter(({ a }) => (a.distance_m ?? 0) >= min)
    .sort((x, y) => y.mps - x.mps)
    .slice(0, n);
}

/** Jaren (nieuwste eerst) waarin deze sport voorkomt. */
export function yearsOf(acts: NumberActivity[], sport?: Sport): number[] {
  const ys = new Set<number>();
  for (const a of acts) if (!sport || a.sport === sport) ys.add(yearOf(a.start_time));
  return [...ys].sort((a, b) => b - a);
}

/** Jaar van een tijdstip in Nederlandse tijd. */
export function yearOf(iso: string): number {
  return Number(new Date(iso).toLocaleDateString("en-CA", { timeZone: "Europe/Amsterdam" }).slice(0, 4));
}
