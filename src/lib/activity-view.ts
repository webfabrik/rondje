// Zet ruwe streams om naar wat de activiteitpagina toont (server-side, klein genoeg voor de browser).
import type { ActivityDetail, Streams } from "./api";
import { duration, elevation, pace, speed, usesPace, type Units } from "./format";
import {
  bestAverage,
  bestEfforts,
  computeSplits,
  elevationGainLoss,
  hasDistance,
  heartRateZones,
  max,
  mean,
  min,
  movingTime,
  nearestPos,
  normalizedPower,
  sampleIndices,
  smooth,
  splitLength,
  timeInZones,
  type ZoneDef,
} from "./stats";

export type ValueFormat = "pace" | "speed" | "int" | "elev" | "dec1";

export interface ChartSeries {
  key: string;
  label: string;
  unit: string;
  color: string;
  values: (number | null)[];
  format: ValueFormat;
  area?: boolean;
  avg: number | null;
  max: number | null;
}

export interface ViewSplit {
  index: number;
  distance_m: number;
  time_s: number;
  speed_mps: number | null;
  elevation_diff_m: number | null;
  avg_heart_rate: number | null;
  avg_power_w: number | null;
  startPos: number;
  endPos: number;
}

export interface ViewEffort {
  label: string;
  value: string;
  sub?: string;
  startPos: number | null;
  endPos: number | null;
}

export interface ActivityView {
  sport: string;
  units: Units;
  xKind: "distance" | "time";
  x: number[]; // km (of mijl) of minuten
  coords: ([number, number] | null)[];
  series: ChartSeries[];
  splits: ViewSplit[];
  splitLength: number;
  efforts: ViewEffort[];
}

export interface ZoneView extends ZoneDef {
  seconds: number;
  pct: number;
}

export interface ActivitySummary {
  movingTime: number | null;
  elapsedTime: number | null;
  gain: number | null;
  loss: number | null;
  maxAltitude: number | null;
  minAltitude: number | null;
  avgSpeed: number | null;
  maxSpeed: number | null;
  avgHr: number | null;
  maxHr: number | null;
  avgCadence: number | null;
  maxCadence: number | null;
  avgPower: number | null;
  maxPower: number | null;
  np: number | null;
  avgTemp: number | null;
  zones: ZoneView[] | null;
  zonesMaxHr: number | null;
}

const RUN_EFFORTS: [number, string][] = [
  [400, "400 m"],
  [1000, "1 km"],
  [1609.344, "1 mijl"],
  [5000, "5 km"],
  [10000, "10 km"],
  [21097.5, "Halve marathon"],
  [42195, "Marathon"],
];
const RIDE_EFFORTS: [number, string][] = [
  [5000, "5 km"],
  [10000, "10 km"],
  [20000, "20 km"],
  [40000, "40 km"],
  [50000, "50 km"],
  [100000, "100 km"],
];
const POWER_WINDOWS: [number, string][] = [
  [5, "5 s"],
  [60, "1 min"],
  [300, "5 min"],
  [1200, "20 min"],
  [3600, "1 uur"],
];

/** Lopen: FIT-cadans is per been; wij tonen stappen per minuut. */
function cadenceFactor(sport: string, s: Streams, avgCadence: number | null) {
  if (sport !== "run" || !s.cadence) return 1;
  const m = mean(s.cadence);
  return m && avgCadence && avgCadence > m * 1.5 ? 2 : m && m < 120 ? 2 : 1;
}

export function buildSummary(
  a: ActivityDetail,
  s: Streams | null,
  opts: { maxHr: number | null; zoneBounds: number[] | null },
): ActivitySummary {
  const time = s?.time_s ?? null;
  const cf = s ? cadenceFactor(a.sport, s, a.avg_cadence) : 1;
  const elev = s?.altitude_m ? elevationGainLoss(s.altitude_m) : null;
  const moving = a.moving_time_s ?? (time && s ? movingTime(time, s.speed_mps, s.distance_m) || null : null);
  const smoothSpeed = s?.speed_mps ? smooth(s.speed_mps, 5) : null;

  let zones: ZoneView[] | null = null;
  const zonesMaxHr = opts.maxHr ?? a.max_heart_rate ?? null;
  if (time && s?.heart_rate && zonesMaxHr) {
    const defs = heartRateZones(zonesMaxHr, opts.zoneBounds);
    const secs = timeInZones(time, s.heart_rate, defs);
    const total = secs.reduce((x, y) => x + y, 0) || 1;
    zones = defs.map((d, i) => ({ ...d, seconds: secs[i], pct: secs[i] / total }));
  }

  return {
    movingTime: moving,
    elapsedTime: a.elapsed_time_s,
    gain: a.elevation_gain_m ?? elev?.gain ?? null,
    loss: a.elevation_loss_m ?? elev?.loss ?? null,
    maxAltitude: max(s?.altitude_m),
    minAltitude: min(s?.altitude_m),
    avgSpeed: a.avg_speed_mps ?? (a.distance_m && moving ? a.distance_m / moving : null),
    maxSpeed: a.max_speed_mps ?? max(smoothSpeed),
    avgHr: a.avg_heart_rate ?? round(mean(s?.heart_rate, time)),
    maxHr: a.max_heart_rate ?? max(s?.heart_rate),
    avgCadence: a.avg_cadence ?? round(mul(mean(s?.cadence, time), cf)),
    maxCadence: round(mul(max(s?.cadence), cf)),
    avgPower: a.avg_power_w ?? round(mean(s?.power_w, time)),
    maxPower: max(s?.power_w),
    np: a.normalized_power_w ?? (time && s?.power_w ? round(normalizedPower(time, s.power_w)) : null),
    avgTemp: s?.temperature_c ? mean(s.temperature_c, time) : null,
    zones,
    zonesMaxHr,
  };
}

const round = (v: number | null) => (v == null ? null : Math.round(v));
const mul = (v: number | null, f: number) => (v == null ? null : v * f);

export function buildView(a: ActivityDetail, s: Streams, units: Units, n = 1200): ActivityView {
  const time = s.time_s ?? [];
  const len = time.length;
  const idx = sampleIndices(len, n);
  const pick = <T,>(arr: (T | null)[] | null | undefined) => (arr ? idx.map((i) => arr[i] ?? null) : null);
  const useDist = hasDistance(s.distance_m);
  const perUnit = units === "imperial" ? 1609.344 : 1000;
  const x = useDist ? idx.map((i) => (s.distance_m?.[i] ?? 0) / perUnit) : idx.map((i) => (time[i] - time[0]) / 60);
  // Afstand moet oplopen; vul gaten met de vorige waarde.
  for (let i = 1; i < x.length; i++) if (!(x[i] >= x[i - 1])) x[i] = x[i - 1];

  const coords = s.lat && s.lng ? idx.map((i) => (s.lat![i] != null && s.lng![i] != null ? ([s.lng![i], s.lat![i]] as [number, number]) : null)) : [];
  const cf = cadenceFactor(a.sport, s, a.avg_cadence);
  const series: ChartSeries[] = [];
  const add = (c: Omit<ChartSeries, "avg" | "max">, full?: (number | null)[] | null) => {
    if (!c.values.some((v) => v != null && v !== 0)) return;
    series.push({ ...c, avg: mean(full ?? c.values, full ? time : undefined), max: max(full ?? c.values) });
  };

  const alt = pick(s.altitude_m);
  if (alt) add({ key: "altitude", label: "Hoogte", unit: units === "imperial" ? "ft" : "m", color: "var(--color-chart-elevation)", values: alt, format: "elev", area: true });

  const speedFull = s.speed_mps ? smooth(s.speed_mps, 9) : null;
  const sp = speedFull ? idx.map((i) => speedFull[i]) : null;
  if (sp) {
    const isPace = usesPace(a.sport);
    add(
      {
        key: "speed",
        label: isPace ? "Tempo" : "Snelheid",
        unit: isPace ? `/${units === "imperial" ? "mi" : "km"}` : units === "imperial" ? "mph" : "km/u",
        color: "var(--color-chart-speed)",
        values: sp,
        format: isPace ? "pace" : "speed",
      },
      speedFull,
    );
  }
  const hr = pick(s.heart_rate);
  if (hr) add({ key: "hr", label: "Hartslag", unit: "bpm", color: "var(--color-chart-heart)", values: hr, format: "int" }, s.heart_rate);
  const cad = s.cadence ? idx.map((i) => (s.cadence![i] == null ? null : (s.cadence![i] as number) * cf)) : null;
  if (cad) add({ key: "cadence", label: "Cadans", unit: a.sport === "run" ? "spm" : "rpm", color: "var(--color-chart-cadence)", values: cad, format: "int" });
  const pw = s.power_w ? smooth(s.power_w, 5) : null;
  if (pw) add({ key: "power", label: "Vermogen", unit: "W", color: "var(--color-chart-power)", values: idx.map((i) => pw[i]), format: "int" }, s.power_w);
  const tmp = pick(s.temperature_c);
  if (tmp) add({ key: "temp", label: "Temperatuur", unit: "°C", color: "#0891b2", values: tmp, format: "dec1" }, s.temperature_c);

  const total = a.distance_m ?? max(s.distance_m) ?? 0;
  const splitM = units === "imperial" ? (a.sport === "ride" ? 5 * 1609.344 : 1609.344) : splitLength(a.sport, total);
  const splits = computeSplits(s, splitM).map((sp) => ({
    index: sp.index,
    distance_m: sp.distance_m,
    time_s: sp.moving_s,
    speed_mps: sp.speed_mps,
    elevation_diff_m: sp.elevation_diff_m,
    avg_heart_rate: sp.avg_heart_rate,
    avg_power_w: sp.avg_power_w,
    startPos: nearestPos(idx, sp.startIdx),
    endPos: nearestPos(idx, sp.endIdx),
  }));

  const efforts: ViewEffort[] = [];
  if (useDist) {
    const list = a.sport === "ride" ? RIDE_EFFORTS : a.sport === "run" ? RUN_EFFORTS : [];
    for (const [d, label] of list) {
      const e = bestEfforts(time, s.distance_m, [d])[0];
      if (!e) continue;
      const v = e.distance_m / e.time_s;
      efforts.push({
        label,
        value: duration(e.time_s),
        sub: a.sport === "ride" ? speed(v, units) : pace(v, units),
        startPos: nearestPos(idx, e.startIdx),
        endPos: nearestPos(idx, e.endIdx),
      });
    }
  }
  if (s.power_w) {
    for (const [w, label] of POWER_WINDOWS) {
      const v = bestAverage(time, s.power_w, w);
      if (v != null) efforts.push({ label: `Vermogen ${label}`, value: `${Math.round(v)} W`, startPos: null, endPos: null });
    }
  }
  if (a.sport === "ride" && s.altitude_m && useDist) {
    const climb = biggestClimb(s, idx);
    if (climb) efforts.push({ ...climb, value: elevation(climb.gain, units), sub: climb.sub });
  }

  return { sport: a.sport, units, xKind: useDist ? "distance" : "time", x, coords, series, splits, splitLength: splitM, efforts };
}

/** Grootste aaneengesloten klim (hoogteverschil van dal naar top, met 3 m tolerantie). */
function biggestClimb(s: Streams, idx: number[]) {
  const alt = smooth(s.altitude_m, 15);
  const dist = s.distance_m!;
  let best: { gain: number; from: number; to: number } | null = null;
  let low = -1;
  let high = -1;
  for (let i = 0; i < alt.length; i++) {
    const v = alt[i];
    if (v == null) continue;
    if (low < 0) {
      low = high = i;
      continue;
    }
    if (v > (alt[high] as number)) high = i;
    if ((alt[high] as number) - v > 3 || i === alt.length - 1) {
      const gain = (alt[high] as number) - (alt[low] as number);
      if (gain > 0 && (!best || gain > best.gain)) best = { gain, from: low, to: high };
      if ((alt[high] as number) - v > 3) low = high = i;
    }
    if (v < (alt[low] as number)) low = high = i;
  }
  if (!best || best.gain < 15) return null;
  const len = ((dist[best.to] ?? 0) - (dist[best.from] ?? 0)) || 1;
  const grade = (best.gain / len) * 100;
  return {
    label: "Grootste klim",
    gain: best.gain,
    sub: `${(len / 1000).toLocaleString("nl-NL", { maximumFractionDigits: 1 })} km · ${grade.toLocaleString("nl-NL", { maximumFractionDigits: 1 })}%`,
    startPos: nearestPos(idx, best.from),
    endPos: nearestPos(idx, best.to),
  };
}
