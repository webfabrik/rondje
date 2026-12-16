// Logica van de routebouwer, los van React en de kaart (ook bruikbaar in de latere app).
//
// Een route bestaat uit punten (waypoints) en tussen elk paar punten een "stuk" (leg).
// Elk stuk wordt apart berekend: verschuif je één punt, dan worden alleen de twee
// stukken ernaast opnieuw berekend. Stukken worden onthouden (cache), zodat
// ongedaan maken en opnieuw doen direct werken.
import {
  PLAN_PROFILES, brouterUrl, climb, haversine, loopWaypoints,
  type Fetcher, type LngLat, type PlanProfile,
} from "./routing.ts";

/** Hoe een stuk getekend wordt: langs wegen (router) of als rechte lijn. */
export type LegMode = "route" | "straight";

export const SURFACES = {
  asfalt: { label: "Asfalt", color: "#3f3f46" },
  verhard: { label: "Klinkers/beton", color: "#71717a" },
  halfverhard: { label: "Gravel/halfverhard", color: "#d97706" },
  onverhard: { label: "Onverhard", color: "#92400e" },
  onbekend: { label: "Onbekend", color: "#d4d4d8" },
} as const;
export type Surface = keyof typeof SURFACES;

export const WAYTYPES = {
  fietspad: { label: "Fietspad", color: "#2563eb" },
  rustig: { label: "Rustige weg", color: "#16a34a" },
  weg: { label: "Weg", color: "#f59e0b" },
  druk: { label: "Drukke weg", color: "#dc2626" },
  pad: { label: "Pad/bospad", color: "#92400e" },
  voetpad: { label: "Voetpad", color: "#a855f7" },
  onbekend: { label: "Onbekend", color: "#d4d4d8" },
} as const;
export type WayType = keyof typeof WAYTYPES;

export interface Leg {
  mode: LegMode;
  /** "router" = berekend, "import" = overgenomen uit activiteit/GPX, "straight" = rechte lijn. */
  source: "router" | "import" | "straight";
  coords: LngLat[];
  ele: (number | null)[];
  /** Per punt: ondergrond en wegtype van het lijnstuk dat in dit punt eindigt (index 0 ongebruikt). */
  surface: Surface[];
  way: WayType[];
  distance_m: number;
}

export interface EditorState {
  points: LngLat[];
  /** modes[i] hoort bij het stuk van punt i naar i+1. */
  modes: LegMode[];
  /** legs[i] is null zolang het stuk nog berekend moet worden. */
  legs: (Leg | null)[];
}

export const EMPTY_STATE: EditorState = { points: [], modes: [], legs: [] };

// ---------- Bewerkingen (puur: geven een nieuwe toestand terug) ----------

export function addPoint(s: EditorState, p: LngLat, mode: LegMode): EditorState {
  if (!s.points.length) return { points: [p], modes: [], legs: [] };
  return { points: [...s.points, p], modes: [...s.modes, mode], legs: [...s.legs, null] };
}

export function movePoint(s: EditorState, i: number, p: LngLat): EditorState {
  const points = s.points.map((q, j) => (j === i ? p : q));
  const legs = s.legs.map((l, j) => (j === i - 1 || j === i ? null : l));
  return { points, modes: s.modes, legs };
}

/** Nieuw punt midden in stuk `leg` (tussen punt leg en leg+1). */
export function insertPoint(s: EditorState, leg: number, p: LngLat): EditorState {
  const points = [...s.points.slice(0, leg + 1), p, ...s.points.slice(leg + 1)];
  const modes = [...s.modes.slice(0, leg + 1), s.modes[leg], ...s.modes.slice(leg + 1)];
  const legs = [...s.legs.slice(0, leg), null, null, ...s.legs.slice(leg + 1)];
  return { points, modes, legs };
}

export function removePoint(s: EditorState, i: number): EditorState {
  const n = s.points.length;
  if (n <= 1) return EMPTY_STATE;
  if (i === 0) return { points: s.points.slice(1), modes: s.modes.slice(1), legs: s.legs.slice(1) };
  if (i === n - 1) return { points: s.points.slice(0, -1), modes: s.modes.slice(0, -1), legs: s.legs.slice(0, -1) };
  return {
    points: [...s.points.slice(0, i), ...s.points.slice(i + 1)],
    modes: [...s.modes.slice(0, i - 1), s.modes[i - 1], ...s.modes.slice(i + 1)],
    legs: [...s.legs.slice(0, i - 1), null, ...s.legs.slice(i + 1)],
  };
}

export function reverseLeg(l: Leg): Leg {
  const n = l.coords.length;
  // surface[j] hoort bij lijnstuk (j-1 → j); na omdraaien hoort dat bij (n-j-1 → n-j).
  const shift = <T,>(a: T[]) => a.map((_, j) => (j === 0 ? a[0] : a[n - j]));
  return {
    ...l,
    coords: [...l.coords].reverse(),
    ele: [...l.ele].reverse(),
    surface: shift(l.surface),
    way: shift(l.way),
  };
}

export function reverseRoute(s: EditorState): EditorState {
  return {
    points: [...s.points].reverse(),
    modes: [...s.modes].reverse(),
    legs: [...s.legs].reverse().map((l) => (l ? reverseLeg(l) : null)),
  };
}

/** Dezelfde weg terug naar de start. */
export function outAndBack(s: EditorState): EditorState {
  if (s.points.length < 2) return s;
  const back = reverseRoute(s);
  return {
    points: [...s.points, ...back.points.slice(1)],
    modes: [...s.modes, ...back.modes],
    legs: [...s.legs, ...back.legs],
  };
}

/** Rondje sluiten: nieuw stuk van het laatste punt terug naar de start. */
export function backToStart(s: EditorState, mode: LegMode): EditorState {
  if (s.points.length < 2) return s;
  return addPoint(s, s.points[0], mode);
}

/** Stuk `leg` (naar punt leg+1) handmatig (rechte lijn) of langs wegen. */
export function setLegMode(s: EditorState, leg: number, mode: LegMode): EditorState {
  if (leg < 0 || leg >= s.modes.length || s.modes[leg] === mode) return s;
  return {
    points: s.points,
    modes: s.modes.map((m, j) => (j === leg ? mode : m)),
    legs: s.legs.map((l, j) => (j === leg ? null : l)),
  };
}

/** Route laten eindigen bij punt i (latere punten vervallen). */
export function endAt(s: EditorState, i: number): EditorState {
  if (i >= s.points.length - 1) return s;
  return { points: s.points.slice(0, i + 1), modes: s.modes.slice(0, i), legs: s.legs.slice(0, i) };
}

/** Route laten beginnen bij punt i (eerdere punten vervallen). */
export function startAt(s: EditorState, i: number): EditorState {
  if (i <= 0) return s;
  return { points: s.points.slice(i), modes: s.modes.slice(i), legs: s.legs.slice(i) };
}

export function setAllModes(s: EditorState, mode: LegMode): EditorState {
  return {
    points: s.points,
    modes: s.modes.map(() => mode),
    legs: s.legs.map((l) => (l && l.mode === mode ? l : null)),
  };
}

/** Na wisselen van sport: berekende stukken opnieuw (geïmporteerde stukken blijven). */
export function invalidateRouted(s: EditorState): EditorState {
  return { ...s, legs: s.legs.map((l) => (l && l.source === "router" ? null : l)) };
}

// ---------- Geschiedenis (ongedaan maken / opnieuw) ----------

export interface History {
  past: EditorState[];
  present: EditorState;
  future: EditorState[];
}

export const newHistory = (present: EditorState = EMPTY_STATE): History => ({ past: [], present, future: [] });

export function commit(h: History, next: EditorState): History {
  if (next === h.present) return h;
  return { past: [...h.past, h.present].slice(-100), present: next, future: [] };
}
export function undo(h: History): History {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}
export function redo(h: History): History {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
}
/** Berekende stukken invullen zonder een nieuwe stap in de geschiedenis. */
export function fillLegs(h: History, legs: (Leg | null)[]): History {
  return { ...h, present: { ...h.present, legs } };
}

// ---------- Stukken berekenen ----------

const key6 = ([x, y]: LngLat) => `${x.toFixed(6)},${y.toFixed(6)}`;
export const legKey = (a: LngLat, b: LngLat, mode: LegMode, profile: PlanProfile) =>
  mode === "straight" ? `straight|${key6(a)}|${key6(b)}` : `${profile}|${key6(a)}|${key6(b)}`;

export function straightLeg(a: LngLat, b: LngLat, ele: [number | null, number | null] = [null, null]): Leg {
  return {
    mode: "straight",
    source: "straight",
    coords: [a, b],
    ele: [...ele],
    surface: ["onbekend", "onbekend"],
    way: ["onbekend", "onbekend"],
    distance_m: haversine(a, b),
  };
}

/** OSM-tags van BRouter (bv. "highway=cycleway surface=asphalt") naar ondergrond. */
export function classifySurface(tags: Record<string, string>): Surface {
  const s = tags.surface;
  if (s) {
    if (/^(asphalt|chipseal)$/.test(s)) return "asfalt";
    if (/^(paved|concrete|concrete:.*|paving_stones|sett|cobblestone|unhewn_cobblestone|bricks|metal|wood)$/.test(s)) return "verhard";
    if (/^(compacted|fine_gravel|gravel|pebblestone|shells|unpaved)$/.test(s)) return "halfverhard";
    return "onverhard"; // ground, dirt, grass, sand, mud, earth, woodchips, ...
  }
  const t = tags.tracktype;
  if (t === "grade1") return "verhard";
  if (t === "grade2" || t === "grade3") return "halfverhard";
  if (t) return "onverhard";
  // Zonder surface-tag zijn gewone wegen vrijwel altijd verhard.
  const h = tags.highway;
  if (h && /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|cycleway|road)(_link)?$/.test(h))
    return "asfalt";
  return "onbekend";
}

export function classifyWay(tags: Record<string, string>): WayType {
  const h = tags.highway;
  if (!h) return tags.route === "ferry" ? "weg" : "onbekend";
  if (h === "cycleway" || (h === "path" && tags.bicycle === "designated")) return "fietspad";
  if (/^(trunk|primary|motorway)(_link)?$/.test(h)) return "druk";
  if (/^(secondary|tertiary|unclassified|road)(_link)?$/.test(h)) return "weg";
  if (/^(residential|living_street|service|pedestrian)$/.test(h)) return "rustig";
  if (/^(track|path|bridleway)$/.test(h)) return "pad";
  if (/^(footway|steps)$/.test(h)) return "voetpad";
  return "onbekend";
}

function parseTags(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const kv of s.split(" ")) {
    const i = kv.indexOf("=");
    if (i > 0) out[kv.slice(0, i)] = kv.slice(i + 1);
  }
  return out;
}

/** Leest een BRouter-GeoJSON-antwoord als één stuk, met ondergrond/wegtype per punt. */
export function parseBrouterLeg(json: unknown): Leg {
  const f = (json as { features?: { geometry?: { type?: string; coordinates?: number[][] }; properties?: { messages?: string[][] } }[] })
    ?.features?.[0];
  const pts = f?.geometry?.type === "LineString" ? f.geometry.coordinates : undefined;
  if (!pts || pts.length < 1) throw new Error("Router gaf geen route terug");
  const msgs = (f?.properties?.messages ?? []).slice(1);
  const lonIdx = 0;
  const latIdx = 1;
  const tagIdx = 9;
  const coords: LngLat[] = [];
  const ele: (number | null)[] = [];
  const surface: Surface[] = [];
  const way: WayType[] = [];
  let m = 0;
  let cls: [Surface, WayType] | null = null;
  const classOf = (row: string[] | undefined): [Surface, WayType] => {
    const tags = parseTags(row?.[tagIdx] ?? "");
    return [classifySurface(tags), classifyWay(tags)];
  };
  let distance = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const c: LngLat = [p[0], p[1]];
    if (i > 0) distance += haversine(coords[coords.length - 1], c);
    coords.push(c);
    ele.push(p.length > 2 && Number.isFinite(p[2]) ? p[2] : null);
    // Een bericht beschrijft het lijnstuk dat eindigt in zijn coördinaat.
    cls ??= classOf(msgs[m]);
    surface.push(i === 0 ? "onbekend" : cls[0]);
    way.push(i === 0 ? "onbekend" : cls[1]);
    const row = msgs[m];
    if (i > 0 && row && Math.round(p[0] * 1e6) === Number(row[lonIdx]) && Math.round(p[1] * 1e6) === Number(row[latIdx])) {
      m++;
      cls = null;
    }
  }
  if (coords.length === 1) {
    // Beide punten vallen op dezelfde plek
    coords.push(coords[0]);
    ele.push(ele[0]);
    surface.push("onbekend");
    way.push("onbekend");
  }
  return { mode: "route", source: "router", coords, ele, surface, way, distance_m: distance };
}

export type LegRouter = (a: LngLat, b: LngLat, profile: PlanProfile, signal?: AbortSignal) => Promise<Leg>;

/** Router via de publieke BRouter (werkt ook direct vanuit de browser: CORS staat open). */
export function brouterLegRouter(fetcher: (url: string, signal?: AbortSignal) => ReturnType<Fetcher>): LegRouter {
  return async (a, b, profile, signal) => {
    const res = await fetcher(brouterUrl([a, b], profile), signal);
    const body = await res.text();
    if (!res.ok) {
      const msg = body.trim().slice(0, 200);
      if (/not mapped|not found|no track/i.test(msg)) throw new NoRouteError("Hier loopt geen weg of pad in de buurt.");
      throw new Error(`Route berekenen mislukt (${res.status})${msg ? `: ${msg}` : ""}`);
    }
    try {
      return parseBrouterLeg(JSON.parse(body));
    } catch {
      throw new Error(`Route berekenen mislukt: ${body.trim().slice(0, 120)}`);
    }
  };
}

export class NoRouteError extends Error {}

/** Cache met berekende stukken, gedeeld tussen bewerkingen. */
export class LegCache {
  private map = new Map<string, Leg>();
  private pending = new Map<string, Promise<Leg>>();
  private router: LegRouter;
  private max: number;
  constructor(router: LegRouter, max = 500) {
    this.router = router;
    this.max = max;
  }

  peek(a: LngLat, b: LngLat, mode: LegMode, profile: PlanProfile): Leg | undefined {
    if (mode === "straight") return straightLeg(a, b);
    return this.map.get(legKey(a, b, mode, profile));
  }

  put(a: LngLat, b: LngLat, mode: LegMode, profile: PlanProfile, leg: Leg) {
    const k = legKey(a, b, mode, profile);
    this.map.delete(k);
    this.map.set(k, leg);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value!);
  }

  async get(a: LngLat, b: LngLat, mode: LegMode, profile: PlanProfile): Promise<Leg> {
    const hit = this.peek(a, b, mode, profile);
    if (hit) return hit;
    const k = legKey(a, b, mode, profile);
    let p = this.pending.get(k);
    if (!p) {
      p = this.router(a, b, profile).then(
        (leg) => {
          this.put(a, b, mode, profile, leg);
          this.pending.delete(k);
          return leg;
        },
        (e) => {
          this.pending.delete(k);
          throw e;
        },
      );
      this.pending.set(k, p);
    }
    return p;
  }
}

/** Vult ontbrekende stukken vanuit de cache (zonder te wachten). */
export function fillFromCache(s: EditorState, cache: LegCache, profile: PlanProfile): (Leg | null)[] {
  return s.legs.map((l, i) => l ?? cache.peek(s.points[i], s.points[i + 1], s.modes[i], profile) ?? null);
}

// ---------- Samenvoegen tot één route ----------

export interface MergedRoute {
  coords: LngLat[];
  ele: (number | null)[];
  /** Cumulatieve afstand per punt (m). */
  dist: number[];
  surface: Surface[];
  way: WayType[];
  /** Index van de coördinaat waar elk waypoint ligt. */
  idx: number[];
  /** Index van het stuk waar elk lijnstuk (eindigend in punt j) bij hoort. */
  legOf: number[];
  distance_m: number;
  elevation_gain_m: number;
  elevation_loss_m: number;
  complete: boolean;
}

export function mergeLegs(s: EditorState): MergedRoute | null {
  if (s.points.length < 2) return null;
  const coords: LngLat[] = [];
  const ele: (number | null)[] = [];
  const dist: number[] = [];
  const surface: Surface[] = [];
  const way: WayType[] = [];
  const idx: number[] = [0];
  const legOf: number[] = [];
  let total = 0;
  let complete = true;
  s.points.slice(0, -1).forEach((a, i) => {
    const b = s.points[i + 1];
    const leg = s.legs[i] ?? straightLeg(a, b);
    if (!s.legs[i]) complete = false;
    leg.coords.forEach((c, j) => {
      if (j === 0 && coords.length) return; // gedeeld punt met vorig stuk
      if (coords.length) total += haversine(coords[coords.length - 1], c);
      coords.push(c);
      ele.push(leg.ele[j] ?? null);
      dist.push(total);
      surface.push(j === 0 ? "onbekend" : leg.surface[j] ?? "onbekend");
      way.push(j === 0 ? "onbekend" : leg.way[j] ?? "onbekend");
      legOf.push(i);
    });
    idx.push(coords.length - 1);
  });
  const { gain, loss } = climb(ele);
  return { coords, ele, dist, surface, way, idx, legOf, distance_m: total, elevation_gain_m: gain, elevation_loss_m: loss, complete };
}

/** Meters per categorie (ondergrond of wegtype), grootste eerst. */
export function breakdown<K extends string>(r: MergedRoute, by: "surface" | "way"): { key: K; m: number; pct: number }[] {
  const arr = r[by] as K[];
  const sum = new Map<K, number>();
  for (let j = 1; j < r.coords.length; j++) sum.set(arr[j], (sum.get(arr[j]) ?? 0) + (r.dist[j] - r.dist[j - 1]));
  const total = r.distance_m || 1;
  return [...sum.entries()]
    .map(([key, m]) => ({ key, m, pct: (m / total) * 100 }))
    .filter((x) => x.m > 0)
    .sort((a, b) => b.m - a.m);
}

/** Helling (%) per punt, gemiddeld over ~`window` meter zodat ruis wegvalt. */
export function gradients(dist: number[], ele: (number | null)[], window = 100): (number | null)[] {
  const out: (number | null)[] = new Array(dist.length).fill(null);
  let lo = 0;
  for (let j = 0; j < dist.length; j++) {
    // Begin van het venster: zo dichtbij mogelijk, maar minstens `window` meter terug.
    while (lo < j - 1 && dist[j] - dist[lo + 1] >= window) lo++;
    let a = lo;
    while (a < j && ele[a] == null) a++;
    if (j === 0 || ele[j] == null || ele[a] == null || a === j || dist[j] - dist[a] < 10) {
      out[j] = j > 0 ? out[j - 1] : null;
      continue;
    }
    out[j] = ((ele[j]! - ele[a]!) / (dist[j] - dist[a])) * 100;
  }
  return out;
}

export function gradientColor(g: number | null): string {
  if (g == null) return "#a1a1aa";
  const a = Math.abs(g);
  if (a < 2) return "#22c55e";
  if (a < 4) return "#eab308";
  if (a < 7) return "#f97316";
  if (a < 10) return "#dc2626";
  return "#7f1d1d";
}

/** Steilste stuk (gemiddeld over ~200 m), in procenten. */
export function maxGradient(r: MergedRoute): number | null {
  const g = gradients(r.dist, r.ele, 200).filter((x): x is number => x != null);
  return g.length ? Math.max(...g.map(Math.abs)) : null;
}

/** Punt en index op `d` meter langs de route (lineair geïnterpoleerd). */
export function pointAt(r: MergedRoute, d: number): { p: LngLat; j: number; ele: number | null } {
  const { dist, coords } = r;
  if (d <= 0) return { p: coords[0], j: 0, ele: r.ele[0] };
  let lo = 0;
  let hi = dist.length - 1;
  if (d >= dist[hi]) return { p: coords[hi], j: hi, ele: r.ele[hi] };
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (dist[mid] < d) lo = mid;
    else hi = mid;
  }
  const t = (d - dist[lo]) / (dist[hi] - dist[lo] || 1);
  const [x1, y1] = coords[lo];
  const [x2, y2] = coords[hi];
  const e1 = r.ele[lo];
  const e2 = r.ele[hi];
  return { p: [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t], j: hi, ele: e1 != null && e2 != null ? e1 + (e2 - e1) * t : (e1 ?? e2) };
}

/** Dichtstbijzijnde afstand langs de route bij een punt (voor hover op de kaart). */
export function nearestDistance(r: MergedRoute, p: LngLat): { d: number; off_m: number } {
  const k = Math.cos((p[1] * Math.PI) / 180);
  let best = { d: 0, off: Infinity };
  for (let j = 1; j < r.coords.length; j++) {
    const [ax, ay] = r.coords[j - 1];
    const [bx, by] = r.coords[j];
    const dx = (bx - ax) * k;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 ? (((p[0] - ax) * k) * dx + (p[1] - ay) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const qx = ax + (bx - ax) * t;
    const qy = ay + (by - ay) * t;
    const off = haversine(p, [qx, qy]);
    if (off < best.off) best = { d: r.dist[j - 1] + (r.dist[j] - r.dist[j - 1]) * t, off };
  }
  return { d: best.d, off_m: best.off };
}

/** Geschatte tijd in seconden, puur ter indicatie. */
export function estimateSeconds(profile: PlanProfile, m: number, gain: number): number {
  const kmh = { run: 10, road: 27, trekking: 18, gravel: 20, mtb: 15 }[profile];
  const climbPenalty = profile === "run" ? 6 : 3; // seconden per hoogtemeter
  return (m / 1000 / kmh) * 3600 + gain * climbPenalty;
}

// ---------- Rondje van X km ----------

/**
 * Rondje van ongeveer `lengthM` meter, per stuk berekend zodat het daarna
 * gewoon bewerkbaar is. Past de straal aan tot de afstand binnen 10% zit.
 */
export async function generateLoop(
  start: LngLat,
  lengthM: number,
  profile: PlanProfile,
  direction: number,
  cache: LegCache,
): Promise<EditorState> {
  let factor = 1.3;
  let best: { s: EditorState; d: number } | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const pts = loopWaypoints(start, lengthM, direction, 4, factor);
    const legs = await Promise.all(pts.slice(0, -1).map((a, i) => cache.get(a, pts[i + 1], "route", profile)));
    const d = legs.reduce((sum, l) => sum + l.distance_m, 0);
    const s: EditorState = { points: pts, modes: legs.map(() => "route"), legs };
    if (!best || Math.abs(d - lengthM) < Math.abs(best.d - lengthM)) best = { s, d };
    const ratio = d / lengthM;
    if (Math.abs(ratio - 1) <= 0.1 || d === 0) break;
    factor *= ratio;
  }
  return best!.s;
}

// ---------- Opslaan en laden ----------

/** Wat we in de kolom routes.waypoints bewaren (versie 2). */
export interface SavedEditorData {
  v: 2;
  profile: PlanProfile;
  points: LngLat[];
  modes: LegMode[];
  /** Coördinaat-index van elk punt in de opgeslagen lijn. */
  idx: number[];
  /** Ondergrond/wegtype als reeksen: [vanaf-index, ondergrond, wegtype]. */
  runs?: [number, Surface, WayType][];
  sources?: Leg["source"][];
}

export function toSaved(s: EditorState, r: MergedRoute, profile: PlanProfile): SavedEditorData {
  const runs: [number, Surface, WayType][] = [];
  for (let j = 1; j < r.coords.length; j++) {
    const last = runs[runs.length - 1];
    if (!last || last[1] !== r.surface[j] || last[2] !== r.way[j]) runs.push([j, r.surface[j], r.way[j]]);
  }
  return {
    v: 2,
    profile,
    points: s.points.map((p, i) => r.coords[r.idx[i]] ?? p),
    modes: s.modes,
    idx: r.idx,
    runs,
    sources: s.legs.map((l, i) => l?.source ?? (s.modes[i] === "straight" ? "straight" : "router")),
  };
}

const isSurface = (x: unknown): x is Surface => typeof x === "string" && x in SURFACES;
const isWay = (x: unknown): x is WayType => typeof x === "string" && x in WAYTYPES;

/**
 * Bouwt de editor-toestand op uit een opgeslagen route. Met v2-gegevens komen
 * alle stukken uit de opgeslagen lijn (geen router nodig). Zonder (bv. een
 * route uit een activiteit) wordt de lijn in stukken van ~1 km verdeeld.
 */
export function fromSaved(
  coords: LngLat[],
  ele: (number | null)[] | null,
  saved: unknown,
): { state: EditorState; profile?: PlanProfile } {
  const d = saved as Partial<SavedEditorData> | null;
  if (
    d?.v === 2 && Array.isArray(d.points) && Array.isArray(d.idx) && Array.isArray(d.modes) &&
    d.idx.length === d.points.length && d.modes.length === d.points.length - 1 &&
    d.idx.every((n, i) => Number.isInteger(n) && n >= 0 && n < coords.length && (i === 0 || n >= d.idx![i - 1]))
  ) {
    const surf: Surface[] = new Array(coords.length).fill("onbekend");
    const way: WayType[] = new Array(coords.length).fill("onbekend");
    const runs = Array.isArray(d.runs) ? d.runs : [];
    runs.forEach(([from, s, w], k) => {
      const to = k + 1 < runs.length ? runs[k + 1][0] : coords.length;
      for (let j = from; j < to && j < coords.length; j++) {
        surf[j] = isSurface(s) ? s : "onbekend";
        way[j] = isWay(w) ? w : "onbekend";
      }
    });
    const legs = d.modes.map((mode, i) => sliceLeg(coords, ele, surf, way, d.idx![i], d.idx![i + 1], mode, d.sources?.[i]));
    return {
      state: { points: d.idx.map((n) => coords[n]), modes: d.modes.map((m) => (m === "straight" ? "straight" : "route")), legs },
      profile: d.profile && d.profile in PLAN_PROFILES ? d.profile : undefined,
    };
  }
  const old = saved as { profile?: string; points?: unknown } | null;
  return { state: splitTrack(coords, ele), profile: old?.profile && old.profile in PLAN_PROFILES ? (old.profile as PlanProfile) : undefined };
}

function sliceLeg(
  coords: LngLat[], ele: (number | null)[] | null, surf: Surface[], way: WayType[],
  from: number, to: number, mode: LegMode, source?: Leg["source"],
): Leg {
  const c = coords.slice(from, to + 1);
  if (c.length === 1) c.push(c[0]);
  let d = 0;
  for (let j = 1; j < c.length; j++) d += haversine(c[j - 1], c[j]);
  const pad = <T,>(a: T[]) => (a.length === 1 ? [a[0], a[0]] : a);
  return {
    mode,
    source: source ?? (mode === "straight" ? "straight" : "import"),
    coords: c,
    ele: pad(ele ? ele.slice(from, to + 1).map((e) => e ?? null) : c.map(() => null)),
    surface: pad(surf.slice(from, to + 1)),
    way: pad(way.slice(from, to + 1)),
    distance_m: d,
  };
}

/** Verdeelt een gereden of geïmporteerde lijn in bewerkbare stukken. */
export function splitTrack(coords: LngLat[], ele: (number | null)[] | null, maxPoints = 40): EditorState {
  if (coords.length < 2) return { points: coords.slice(0, 1), modes: [], legs: [] };
  let total = 0;
  const dist = [0];
  for (let j = 1; j < coords.length; j++) dist.push((total += haversine(coords[j - 1], coords[j])));
  const step = Math.max(500, total / maxPoints);
  const idx = [0];
  for (let j = 1; j < coords.length - 1; j++) if (dist[j] - dist[idx[idx.length - 1]] >= step) idx.push(j);
  idx.push(coords.length - 1);
  const surf: Surface[] = coords.map(() => "onbekend");
  const way: WayType[] = coords.map(() => "onbekend");
  const legs = idx.slice(0, -1).map((from, i) => sliceLeg(coords, ele, surf, way, from, idx[i + 1], "route", "import"));
  return { points: idx.map((n) => coords[n]), modes: legs.map(() => "route"), legs };
}

/** Leest trk- of rte-punten uit een GPX-bestand (zonder DOM, dus ook op de server). */
export function parseGpx(xml: string): { name: string | null; coords: LngLat[]; ele: (number | null)[] } {
  const coords: LngLat[] = [];
  const ele: (number | null)[] = [];
  const re = /<(trkpt|rtept)\b([^>]*?)(\/>|>([\s\S]*?)<\/\1>)/g;
  for (const m of xml.matchAll(re)) {
    const lat = Number(/\blat\s*=\s*["']([^"']+)["']/.exec(m[2])?.[1]);
    const lon = Number(/\blon\s*=\s*["']([^"']+)["']/.exec(m[2])?.[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const e = m[4] ? Number(/<ele>\s*([^<]+)<\/ele>/.exec(m[4])?.[1]) : NaN;
    coords.push([lon, lat]);
    ele.push(Number.isFinite(e) ? e : null);
  }
  const name = /<(?:trk|rte|metadata)>[\s\S]*?<name>([^<]*)<\/name>/.exec(xml)?.[1]?.trim() || null;
  return { name: name ? name.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">") : null, coords, ele };
}

/** Haalt punten weg die vrijwel op een rechte lijn liggen (Douglas-Peucker, tolerantie in meters). */
export function simplify(coords: LngLat[], ele: (number | null)[], tolM = 3): { coords: LngLat[]; ele: (number | null)[] } {
  if (coords.length < 3) return { coords, ele };
  const keep = new Uint8Array(coords.length);
  keep[0] = keep[coords.length - 1] = 1;
  const k = Math.cos((coords[0][1] * Math.PI) / 180) * 111320;
  const stack: [number, number][] = [[0, coords.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let maxD = 0;
    let idx = -1;
    const [ax, ay] = coords[a];
    const [bx, by] = coords[b];
    const dx = (bx - ax) * k;
    const dy = (by - ay) * 111320;
    const len = Math.hypot(dx, dy);
    for (let i = a + 1; i < b; i++) {
      const px = (coords[i][0] - ax) * k;
      const py = (coords[i][1] - ay) * 111320;
      const d = len ? Math.abs(px * dy - py * dx) / len : Math.hypot(px, py);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > tolM && idx > 0) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  const outC: LngLat[] = [];
  const outE: (number | null)[] = [];
  keep.forEach((v, i) => {
    if (v) {
      outC.push(coords[i]);
      outE.push(ele[i]);
    }
  });
  return { coords: outC, ele: outE };
}
