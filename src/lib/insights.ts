// Inzichten: highlights, totalen, vorm, reeksen en mijlpalen.
// Puur rekenwerk zonder React of Supabase (ook bruikbaar in de latere app en in tests).
// De zware stukken (beste tijden uit de streams) rekent de database al uit, zie
// migratie *_insights.sql; hier wordt alleen gecombineerd en opgemaakt.
import type { Sport } from "./connectors/types.ts";
import { duration, km, type Units } from "./format.ts";

// ---------- Highlights in de activiteitenlijst ----------

export type HighlightKind = "pr" | "top3" | "longest" | "most_elevation";

export interface Highlight {
  activity_id: string;
  sport: Sport;
  kind: HighlightKind;
  effort_kind: "distance" | "power" | null;
  /** distance: meters, power: seconden */
  target: number | null;
  /** distance: tijd in s, power: watt, longest: meters, most_elevation: meters */
  value: number;
  current_rank: number | null;
}

export interface HighlightChip {
  label: string;
  /** Uitleg voor tooltip en schermlezer. */
  title: string;
  tone: "gold" | "silver" | "info";
}

const DISTANCE_NAMES: [number, string][] = [
  [400, "400 m"],
  [1000, "1 km"],
  [1609.344, "1 mijl"],
  [5000, "5 km"],
  [10000, "10 km"],
  [20000, "20 km"],
  [21097.5, "halve marathon"],
  [40000, "40 km"],
  [42195, "marathon"],
  [50000, "50 km"],
  [100000, "100 km"],
];
const POWER_NAMES: [number, string][] = [
  [5, "5 s"],
  [60, "1 min"],
  [300, "5 min"],
  [1200, "20 min"],
  [3600, "1 uur"],
];

/** Naam van een afstand (meters) of vermogensduur (seconden). */
export function effortName(kind: "distance" | "power", target: number): string {
  const list = kind === "distance" ? DISTANCE_NAMES : POWER_NAMES;
  const hit = list.find(([t]) => Math.abs(t - target) < 0.5);
  if (hit) return hit[1];
  return kind === "distance" ? km(target) : duration(target);
}

/** Korte omschrijving van een prestatie: "5 km in 24:10" of "5 min 312 W". */
export function effortValue(kind: "distance" | "power", value: number): string {
  return kind === "distance" ? duration(value) : `${Math.round(value)} W`;
}

const SPORT_NOUN: Partial<Record<Sport, string>> = { run: "run", ride: "rit", walk: "wandeling", hike: "hike", swim: "zwemsessie" };

const ordinal = (n: number) => `${n}e`;

/**
 * Zet highlights van één activiteit om in maximaal `max` labels, belangrijkste eerst:
 * records (langste afstand eerst), dan langste/meeste hoogtemeters, dan top 3.
 */
export function highlightChips(hs: Highlight[], units: Units = "metric", max = 3): HighlightChip[] {
  const order = (h: Highlight) =>
    h.kind === "pr" ? 0 : h.kind === "longest" ? 1 : h.kind === "most_elevation" ? 2 : 3;
  const sorted = [...hs].sort(
    (a, b) =>
      order(a) - order(b) ||
      // Bij records: afstand voor vermogen, langere afstand/duur eerst.
      (a.effort_kind === b.effort_kind ? 0 : a.effort_kind === "distance" ? -1 : 1) ||
      (b.target ?? 0) - (a.target ?? 0),
  );
  const noun = (s: Sport) => SPORT_NOUN[s] ?? "activiteit";
  const out: HighlightChip[] = [];
  for (const h of sorted) {
    if (out.length >= max) break;
    if ((h.kind === "pr" || h.kind === "top3") && h.effort_kind && h.target != null) {
      const name = effortName(h.effort_kind, h.target);
      const what = h.effort_kind === "power" ? `${name} vermogen` : name;
      const val = effortValue(h.effort_kind, h.value);
      if (h.kind === "pr") {
        const still = h.current_rank === 1;
        out.push({
          label: `PR ${what}`,
          title: `Persoonlijk record ${what}: ${val}${still ? " (nog steeds je beste)" : `, inmiddels je ${ordinal(h.current_rank ?? 2)} beste`}`,
          tone: still ? "gold" : "silver",
        });
      } else {
        out.push({
          label: `${ordinal(h.current_rank ?? 2)} beste ${what}`,
          title: `Je ${ordinal(h.current_rank ?? 2)} beste ${what} ooit: ${val}`,
          tone: "silver",
        });
      }
    } else if (h.kind === "longest") {
      out.push({ label: `Langste ${noun(h.sport)}`, title: `Langste ${noun(h.sport)} tot dan toe: ${km(h.value, units)}`, tone: "info" });
    } else if (h.kind === "most_elevation") {
      out.push({ label: "Meeste hoogtemeters", title: `Meeste hoogtemeters tot dan toe: ${Math.round(h.value)} m`, tone: "info" });
    }
  }
  return out;
}

/** Groepeer highlights per activiteit. */
export function groupHighlights(hs: Highlight[]): Map<string, Highlight[]> {
  const m = new Map<string, Highlight[]>();
  for (const h of hs) {
    const list = m.get(h.activity_id);
    if (list) list.push(h);
    else m.set(h.activity_id, [h]);
  }
  return m;
}

// ---------- Totalen per periode ----------

export interface WeekRow {
  sport: Sport;
  /** Maandag van de week, "YYYY-MM-DD". */
  week: string;
  activities: number;
  distance_m: number;
  time_s: number;
  elevation_gain_m: number;
  longest_m: number | null;
  max_elevation_m: number | null;
}

export interface Totals {
  activities: number;
  distance_m: number;
  time_s: number;
  elevation_gain_m: number;
}

const EMPTY: Totals = { activities: 0, distance_m: 0, time_s: 0, elevation_gain_m: 0 };

/** Optellen van weekrijen, optioneel vanaf een maandag (inclusief) en voor één sport. */
export function sumWeeks(rows: WeekRow[], opts: { from?: string; sport?: Sport } = {}): Totals {
  const t = { ...EMPTY };
  for (const r of rows) {
    if (opts.from && r.week < opts.from) continue;
    if (opts.sport && r.sport !== opts.sport) continue;
    t.activities += r.activities;
    t.distance_m += Number(r.distance_m);
    t.time_s += Number(r.time_s);
    t.elevation_gain_m += Number(r.elevation_gain_m);
  }
  return t;
}

/** Maandag (lokale datum) van de week waarin `d` valt, als "YYYY-MM-DD". */
export function mondayOf(d: Date): string {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return isoDate(x);
}

export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return isoDate(new Date(y, m - 1, d + n));
}

/** De laatste `n` weken (oudste eerst) met hun totalen; weken zonder activiteit zijn 0. */
export function weeklySeries(rows: WeekRow[], today: Date, n = 12, sport?: Sport): { week: string; totals: Totals }[] {
  const last = mondayOf(today);
  const out: { week: string; totals: Totals }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const week = addDays(last, -7 * i);
    out.push({ week, totals: sumWeeks(rows.filter((r) => r.week === week), { sport }) });
  }
  return out;
}

// ---------- Reeksen ----------

/**
 * Aantal weken op rij met minstens één activiteit. De huidige reeks telt door
 * als deze week nog leeg is maar vorige week niet (de week is nog niet voorbij).
 */
export function weekStreaks(weeks: string[], today: Date): { current: number; longest: number } {
  const set = new Set(weeks);
  const sorted = [...set].sort();
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const w of sorted) {
    run = prev && addDays(prev, 7) === w ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = w;
  }
  let cursor = mondayOf(today);
  if (!set.has(cursor)) cursor = addDays(cursor, -7);
  let current = 0;
  while (set.has(cursor)) {
    current++;
    cursor = addDays(cursor, -7);
  }
  return { current, longest };
}

// ---------- Vorm (trainingsbelasting) ----------

export interface LoadActivity {
  start_time: string;
  /** Beweegtijd, anders totale tijd, in seconden. */
  time_s: number | null;
  avg_heart_rate: number | null;
}

/**
 * Trainingsbelasting van één activiteit volgens Banister-TRIMP:
 * minuten × HRR × 0,64 × e^(1,92 × HRR), met HRR = (gem. hartslag − rust) / (max − rust).
 * Zonder hartslag rekenen we met een rustige duurinspanning (HRR 0,6).
 */
export function trimp(timeS: number, avgHr: number | null, restHr: number, maxHr: number): number {
  if (!(timeS > 0)) return 0;
  let hrr = 0.6;
  if (avgHr && maxHr > restHr) hrr = Math.min(1, Math.max(0, (avgHr - restHr) / (maxHr - restHr)));
  return (timeS / 60) * hrr * 0.64 * Math.exp(1.92 * hrr);
}

export interface FormPoint {
  date: string;
  /** Fitheid: belasting gemiddeld over ~6 weken (42 dagen). */
  fitness: number;
  /** Vermoeidheid: belasting gemiddeld over ~1 week (7 dagen). */
  fatigue: number;
  /** Vorm = fitheid − vermoeidheid. Positief: uitgerust, sterk negatief: veel vermoeidheid. */
  form: number;
}

/**
 * Fitheid, vermoeidheid en vorm per dag (exponentieel gewogen, zoals CTL/ATL/TSB).
 * Geeft de laatste `days` dagen t/m `today`; de opbouw start 120 dagen eerder.
 */
export function formSeries(
  acts: LoadActivity[],
  today: Date,
  opts: { restHr?: number | null; maxHr?: number | null; days?: number } = {},
): FormPoint[] {
  const rest = opts.restHr ?? 60;
  const maxHr = opts.maxHr ?? 190;
  const days = opts.days ?? 90;
  const perDay = new Map<string, number>();
  for (const a of acts) {
    const d = isoDate(new Date(a.start_time));
    perDay.set(d, (perDay.get(d) ?? 0) + trimp(a.time_s ?? 0, a.avg_heart_rate, rest, maxHr));
  }
  const end = isoDate(today);
  const warmup = 120;
  let day = addDays(end, -(days + warmup - 1));
  let fitness = 0;
  let fatigue = 0;
  const kF = 1 - Math.exp(-1 / 42);
  const kA = 1 - Math.exp(-1 / 7);
  const out: FormPoint[] = [];
  for (let i = 0; i < days + warmup; i++) {
    const load = perDay.get(day) ?? 0;
    // Vorm van vandaag = gisteren fitheid − gisteren vermoeidheid (vóór de training van vandaag).
    const form = fitness - fatigue;
    fitness += (load - fitness) * kF;
    fatigue += (load - fatigue) * kA;
    if (i >= warmup) out.push({ date: day, fitness, fatigue, form });
    day = addDays(day, 1);
  }
  return out;
}

export interface FormStatus {
  label: string;
  description: string;
  tone: "good" | "neutral" | "warning";
}

/** Uitleg bij een vormgetal. De grenzen zijn een vuistregel, geen medisch advies. */
export function formStatus(p: FormPoint | undefined): FormStatus {
  if (!p || p.fitness < 1) {
    return { label: "Nog te weinig data", description: "Na een paar weken trainen zie je hier hoe fit en hoe moe je bent.", tone: "neutral" };
  }
  if (p.form > 10) return { label: "Fris", description: "Goed uitgerust. Klaar voor een stevige training of een wedstrijd.", tone: "good" };
  if (p.form > -10) return { label: "In balans", description: "Belasting en herstel houden elkaar in evenwicht.", tone: "neutral" };
  if (p.form > -30) return { label: "Aan het opbouwen", description: "Je traint meer dan je gewend bent. Zo word je fitter, plan ook rust.", tone: "good" };
  return { label: "Veel vermoeidheid", description: "Je belasting ligt ver boven wat je gewend bent. Neem wat rust.", tone: "warning" };
}

// ---------- Mijlpalen ----------

export interface Milestone {
  id: string;
  title: string;
  description: string;
  achieved: boolean;
  /** 0..1 richting deze mijlpaal. */
  progress: number;
}

const DISTANCE_STEPS_KM = [50, 100, 250, 500, 1000, 2500, 5000, 10000];
const COUNT_STEPS = [1, 10, 25, 50, 100, 250, 500, 1000];
const STREAK_STEPS = [2, 4, 8, 12, 26, 52];
const ELEVATION_STEPS_M = [1000, 2500, 5000, 8849, 20000, 50000];

function ladder(
  id: string,
  value: number,
  steps: number[],
  text: (step: number) => { title: string; description: string },
): Milestone[] {
  // Behaalde treden plus de eerstvolgende als doel.
  const out: Milestone[] = [];
  for (const step of steps) {
    const achieved = value >= step;
    out.push({ id: `${id}-${step}`, ...text(step), achieved, progress: Math.min(1, value / step) });
    if (!achieved) break;
  }
  return out;
}

const SPORT_TOTAL_NAME: Partial<Record<Sport, string>> = { run: "gelopen", ride: "gefietst", walk: "gewandeld", hike: "gehiket" };

/** Mijlpalen uit de weektotalen. Geeft per ladder de behaalde treden en het volgende doel. */
export function milestones(rows: WeekRow[], today: Date, units: Units = "metric"): Milestone[] {
  const out: Milestone[] = [];
  const total = sumWeeks(rows);
  out.push(
    ...ladder("count", total.activities, COUNT_STEPS, (n) => ({
      title: n === 1 ? "Eerste activiteit" : `${n} activiteiten`,
      description: n === 1 ? "Je eerste activiteit in Rondje." : `${n} activiteiten vastgelegd.`,
    })),
  );
  for (const sport of ["run", "ride", "walk", "hike"] as Sport[]) {
    const t = sumWeeks(rows, { sport });
    if (t.activities === 0) continue;
    const name = SPORT_TOTAL_NAME[sport] ?? "afgelegd";
    out.push(
      ...ladder(`dist-${sport}`, t.distance_m / 1000, DISTANCE_STEPS_KM, (k) => ({
        title: `${km(k * 1000, units).replace(",00", "")} ${name}`,
        description: `In totaal ${km(k * 1000, units).replace(",00", "")} ${name}.`,
      })),
    );
  }
  out.push(
    ...ladder("elev", total.elevation_gain_m, ELEVATION_STEPS_M, (m) => ({
      title: m === 8849 ? "Mount Everest" : `${m.toLocaleString("nl-NL")} hoogtemeters`,
      description: m === 8849 ? "Samen 8.849 hoogtemeters geklommen: de Mount Everest." : `Samen ${m.toLocaleString("nl-NL")} m geklommen.`,
    })),
  );
  const streak = weekStreaks(
    rows.filter((r) => r.activities > 0).map((r) => r.week),
    today,
  ).longest;
  out.push(
    ...ladder("streak", streak, STREAK_STEPS, (w) => ({
      title: `${w} weken op rij`,
      description: `${w} weken achter elkaar minstens één activiteit.`,
    })),
  );
  return out;
}
