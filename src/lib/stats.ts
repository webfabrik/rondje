// Analyse van activiteit-streams: splits, hartslagzones, beste prestaties, vermogen.
// Puur rekenwerk zonder afhankelijkheden, dus ook bruikbaar in de latere app en in tests.

export type Series = (number | null)[] | null | undefined;

export interface StreamInput {
  time_s: number[] | null;
  distance_m?: Series;
  altitude_m?: Series;
  heart_rate?: Series;
  speed_mps?: Series;
  cadence?: Series;
  power_w?: Series;
  temperature_c?: Series;
  lat?: Series;
  lng?: Series;
}

/** Tijdstap tussen samples; langere gaten (pauzes) tellen maximaal zo lang mee. */
const MAX_DT = 30;
/** Onder deze snelheid (m/s) sta je stil. */
export const MOVING_MPS = 0.6;

const num = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);

export function dtAt(time: number[], i: number): number {
  if (i <= 0) return 0;
  return Math.min(Math.max(time[i] - time[i - 1], 0), MAX_DT);
}

/** Gemiddelde van de geldige waarden (optioneel tijdgewogen). */
export function mean(values: Series, time?: number[] | null): number | null {
  if (!values) return null;
  let sum = 0;
  let w = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (!num(v)) continue;
    const wi = time ? dtAt(time, i) : 1;
    if (wi === 0) continue;
    sum += v * wi;
    w += wi;
  }
  return w ? sum / w : null;
}

export function max(values: Series): number | null {
  if (!values) return null;
  let m: number | null = null;
  for (const v of values) if (num(v) && (m == null || v > m)) m = v;
  return m;
}

export function min(values: Series): number | null {
  if (!values) return null;
  let m: number | null = null;
  for (const v of values) if (num(v) && (m == null || v < m)) m = v;
  return m;
}

/** Voortschrijdend gemiddelde over een venster van n samples (tegen GPS-pieken). */
export function smooth(values: Series, n = 5): (number | null)[] {
  if (!values) return [];
  const out: (number | null)[] = new Array(values.length).fill(null);
  const half = Math.floor(n / 2);
  for (let i = 0; i < values.length; i++) {
    let s = 0;
    let c = 0;
    for (let j = Math.max(0, i - half); j <= Math.min(values.length - 1, i + half); j++) {
      const v = values[j];
      if (num(v)) {
        s += v;
        c++;
      }
    }
    out[i] = num(values[i]) && c ? s / c : null;
  }
  return out;
}

/** Stijging en daling in meters, met een drempel tegen ruis van de hoogtemeter. */
export function elevationGainLoss(alt: Series, threshold = 2): { gain: number; loss: number } {
  let gain = 0;
  let loss = 0;
  if (!alt) return { gain, loss };
  let ref: number | null = null;
  for (const v of alt) {
    if (!num(v)) continue;
    if (ref == null) {
      ref = v;
      continue;
    }
    const d = v - ref;
    if (d >= threshold) {
      gain += d;
      ref = v;
    } else if (d <= -threshold) {
      loss -= d;
      ref = v;
    }
  }
  return { gain, loss };
}

/** Beweegtijd: alleen tijd waarin je sneller gaat dan MOVING_MPS. */
export function movingTime(time: number[], speed: Series, distance?: Series): number {
  let t = 0;
  for (let i = 1; i < time.length; i++) {
    let v = speed?.[i];
    if (!num(v) && distance) {
      const a = distance[i - 1];
      const b = distance[i];
      const dt = time[i] - time[i - 1];
      if (num(a) && num(b) && dt > 0) v = (b - a) / dt;
    }
    if (num(v) && v >= MOVING_MPS) t += dtAt(time, i);
  }
  return t;
}

/** Heeft deze activiteit een bruikbare afstandsreeks (geen loopband met alleen nullen)? */
export function hasDistance(distance: Series, minM = 200): boolean {
  if (!distance) return false;
  const last = max(distance);
  return last != null && last >= minM;
}

// ---------- Splits ----------

export interface Split {
  index: number; // 1, 2, 3, ...
  distance_m: number; // lengte van deze split (laatste kan korter zijn)
  time_s: number; // verstreken tijd
  moving_s: number;
  speed_mps: number | null; // gemiddelde snelheid over de beweegtijd
  elevation_diff_m: number | null; // eind - begin
  gain_m: number;
  avg_heart_rate: number | null;
  avg_power_w: number | null;
  avg_cadence: number | null;
  startIdx: number;
  endIdx: number;
}

/** Splits per `splitM` meter (1000 = per km). Een laatste stuk korter dan 10% vervalt. */
export function computeSplits(s: StreamInput, splitM = 1000): Split[] {
  const time = s.time_s;
  const dist = s.distance_m;
  if (!time || !dist || !hasDistance(dist)) return [];
  const splits: Split[] = [];
  let startIdx = firstIndex(dist);
  if (startIdx < 0) return [];
  let next = splitM;
  const build = (endIdx: number, length: number) => {
    const sub = (arr: Series) => (arr ? arr.slice(startIdx, endIdx + 1) : null);
    const t = time.slice(startIdx, endIdx + 1);
    const elapsed = time[endIdx] - time[startIdx];
    const moving = movingTime(t, sub(s.speed_mps), sub(dist)) || elapsed;
    const a0 = nearestValue(s.altitude_m, startIdx);
    const a1 = nearestValue(s.altitude_m, endIdx);
    splits.push({
      index: splits.length + 1,
      distance_m: length,
      time_s: elapsed,
      moving_s: moving,
      speed_mps: moving > 0 ? length / moving : null,
      elevation_diff_m: a0 != null && a1 != null ? a1 - a0 : null,
      gain_m: elevationGainLoss(sub(s.altitude_m)).gain,
      avg_heart_rate: roundOrNull(mean(sub(s.heart_rate))),
      avg_power_w: roundOrNull(mean(sub(s.power_w))),
      avg_cadence: roundOrNull(mean(sub(s.cadence))),
      startIdx,
      endIdx,
    });
  };
  for (let i = startIdx + 1; i < dist.length; i++) {
    const d = dist[i];
    if (!num(d)) continue;
    if (d >= next) {
      build(i, splitM);
      startIdx = i;
      next += splitM;
    }
  }
  const lastIdx = lastIndex(dist);
  const startD = dist[startIdx] ?? 0;
  const rest = (dist[lastIdx] ?? 0) - (startD as number);
  if (lastIdx > startIdx && rest >= splitM * 0.1) build(lastIdx, rest);
  return splits;
}

function firstIndex(a: (number | null)[]): number {
  return a.findIndex((v) => num(v));
}
function lastIndex(a: (number | null)[]): number {
  for (let i = a.length - 1; i >= 0; i--) if (num(a[i])) return i;
  return -1;
}
function nearestValue(a: Series, i: number): number | null {
  if (!a) return null;
  for (let d = 0; d < 30; d++) {
    if (num(a[i - d])) return a[i - d] as number;
    if (num(a[i + d])) return a[i + d] as number;
  }
  return null;
}
const roundOrNull = (v: number | null) => (v == null ? null : Math.round(v));

/** Splitlengte: per km voor lopen/wandelen, per 5 km voor fietsen. */
export function splitLength(sport: string, totalM: number): number {
  if (sport === "ride") return totalM > 120_000 ? 10_000 : 5_000;
  return 1000;
}

// ---------- Hartslagzones ----------

export interface ZoneDef {
  zone: number; // 1..5
  name: string;
  min: number; // bpm, inclusief
  max: number | null; // bpm, exclusief; null = open
}

const ZONE_NAMES = ["Herstel", "Duur", "Tempo", "Drempel", "Maximaal"];

/**
 * Vijf zones. `bounds` zijn de bovengrenzen van zone 1-4 (eigen instelling);
 * anders standaard 60/70/80/90% van de max. hartslag.
 */
export function heartRateZones(maxHr: number, bounds?: number[] | null): ZoneDef[] {
  const b =
    bounds && bounds.length === 4 && bounds.every((v, i) => v > 0 && (i === 0 || v > bounds[i - 1]))
      ? bounds
      : [0.6, 0.7, 0.8, 0.9].map((p) => Math.round(maxHr * p));
  return ZONE_NAMES.map((name, i) => ({ zone: i + 1, name, min: i === 0 ? 0 : b[i - 1], max: i < 4 ? b[i] : null }));
}

/** Seconden per zone. */
export function timeInZones(time: number[], hr: Series, zones: ZoneDef[]): number[] {
  const out = zones.map(() => 0);
  if (!hr) return out;
  for (let i = 1; i < time.length; i++) {
    const v = hr[i];
    if (!num(v)) continue;
    const z = zones.findIndex((zd) => v >= zd.min && (zd.max == null || v < zd.max));
    if (z >= 0) out[z] += dtAt(time, i);
  }
  return out;
}

// ---------- Beste prestaties ----------

export interface BestEffort {
  distance_m: number;
  time_s: number;
  startIdx: number;
  endIdx: number;
}

/** Snelste tijd over elke gevraagde afstand (twee-pointer over de afstandsreeks). */
export function bestEfforts(time: number[], dist: Series, distances: number[]): BestEffort[] {
  if (!dist || !hasDistance(dist)) return [];
  const idx: number[] = [];
  for (let i = 0; i < dist.length; i++) if (num(dist[i])) idx.push(i);
  const total = (dist[idx[idx.length - 1]] as number) - (dist[idx[0]] as number);
  const out: BestEffort[] = [];
  for (const target of distances) {
    if (target > total) continue;
    let best: BestEffort | null = null;
    let lo = 0;
    for (let hi = 0; hi < idx.length; hi++) {
      const dHi = dist[idx[hi]] as number;
      while (lo < hi && dHi - (dist[idx[lo + 1]] as number) >= target) lo++;
      const covered = dHi - (dist[idx[lo]] as number);
      if (covered >= target) {
        const t = time[idx[hi]] - time[idx[lo]];
        if (t > 0 && (!best || t < best.time_s)) best = { distance_m: target, time_s: t, startIdx: idx[lo], endIdx: idx[hi] };
      }
    }
    if (best) out.push(best);
  }
  return out;
}

/** Hoogste gemiddelde waarde over een tijdsvenster (bv. beste 5 min vermogen). */
export function bestAverage(time: number[], values: Series, windowS: number): number | null {
  if (!values || time.length < 2) return null;
  const total = time[time.length - 1] - time[0];
  if (total < windowS) return null;
  let best: number | null = null;
  let lo = 0;
  let sum = 0;
  let w = 0;
  for (let hi = 1; hi < time.length; hi++) {
    const dt = dtAt(time, hi);
    const v = values[hi];
    if (num(v)) {
      sum += v * dt;
      w += dt;
    }
    while (lo < hi && time[hi] - time[lo + 1] >= windowS) {
      lo++;
      const dtl = dtAt(time, lo);
      const vl = values[lo];
      if (num(vl)) {
        sum -= vl * dtl;
        w -= dtl;
      }
    }
    if (time[hi] - time[lo] >= windowS && w > 0) {
      const avg = sum / w;
      if (best == null || avg > best) best = avg;
    }
  }
  return best;
}

/** Normalized Power (30 s rollend gemiddelde, 4e macht). */
export function normalizedPower(time: number[], power: Series): number | null {
  if (!power) return null;
  const rolled: number[] = [];
  let lo = 0;
  let sum = 0;
  let w = 0;
  for (let hi = 1; hi < time.length; hi++) {
    const dt = dtAt(time, hi);
    const v = power[hi];
    if (num(v)) {
      sum += v * dt;
      w += dt;
    }
    while (lo < hi && time[hi] - time[lo + 1] >= 30) {
      lo++;
      const vl = power[lo];
      const dtl = dtAt(time, lo);
      if (num(vl)) {
        sum -= vl * dtl;
        w -= dtl;
      }
    }
    if (time[hi] - time[lo] >= 30 && w > 0) rolled.push(sum / w);
  }
  if (!rolled.length) return null;
  const m4 = rolled.reduce((a, v) => a + v ** 4, 0) / rolled.length;
  return m4 ** 0.25;
}

// ---------- Voor grafieken ----------

/** Indices van maximaal `n` gelijk verdeelde samples (eerste en laatste altijd mee). */
export function sampleIndices(length: number, n = 1000): number[] {
  if (length <= n) return Array.from({ length }, (_, i) => i);
  const out: number[] = [];
  const step = (length - 1) / (n - 1);
  for (let k = 0; k < n; k++) out.push(Math.round(k * step));
  return out;
}

/** Dichtstbijzijnde positie in een gesorteerde indexlijst. */
export function nearestPos(sorted: number[], idx: number): number {
  let lo = 0;
  let hi = sorted.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < idx) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(sorted[lo - 1] - idx) < Math.abs(sorted[lo] - idx)) return lo - 1;
  return lo;
}
