// Routeplanner: routes berekenen over OSM-paden via BRouter (gratis, geen sleutel).
// Puur TypeScript zonder framework, zodat de latere app dit kan hergebruiken.

export type LngLat = [number, number];

/** Soort route die de planner kent, met het BRouter-profiel dat erbij hoort. */
export const PLAN_PROFILES = {
  run: { label: "Hardlopen", sport: "run", brouter: "hiking-mountain" },
  road: { label: "Racefiets", sport: "ride", brouter: "fastbike" },
  trekking: { label: "Toerfiets", sport: "ride", brouter: "trekking" },
  gravel: { label: "Gravel", sport: "ride", brouter: "gravel" },
  mtb: { label: "MTB", sport: "ride", brouter: "mtb" },
} as const;
export type PlanProfile = keyof typeof PLAN_PROFILES;
export const isPlanProfile = (p: unknown): p is PlanProfile => typeof p === "string" && p in PLAN_PROFILES;

export interface PlannedRoute {
  coords: LngLat[];
  elevation_m: (number | null)[];
  /** Cumulatieve afstand per punt in meters. */
  distance_along_m: number[];
  distance_m: number;
  elevation_gain_m: number;
  elevation_loss_m: number;
  /** Punten waar de route langs moet (incl. start en eind). */
  waypoints: LngLat[];
}

export const BROUTER_URL = "https://brouter.de/brouter";

export function brouterUrl(points: LngLat[], profile: PlanProfile, base = BROUTER_URL): string {
  const lonlats = points.map(([x, y]) => `${x.toFixed(6)},${y.toFixed(6)}`).join("|");
  const q = new URLSearchParams({
    lonlats,
    profile: PLAN_PROFILES[profile].brouter,
    alternativeidx: "0",
    format: "geojson",
  });
  return `${base}?${q}`;
}

/** Afstand in meters tussen twee punten (haversine). */
export function haversine([x1, y1]: LngLat, [x2, y2]: LngLat): number {
  const R = 6371008.8;
  const r = Math.PI / 180;
  const dLat = (y2 - y1) * r;
  const dLng = (x2 - x1) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(y1 * r) * Math.cos(y2 * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Stijgen/dalen met een drempel, zodat ruis in hoogtedata niet optelt. */
export function climb(ele: (number | null)[], threshold = 3): { gain: number; loss: number } {
  let gain = 0;
  let loss = 0;
  let ref: number | null = null;
  for (const e of ele) {
    if (e == null) continue;
    if (ref == null) {
      ref = e;
      continue;
    }
    const d = e - ref;
    if (d >= threshold) {
      gain += d;
      ref = e;
    } else if (d <= -threshold) {
      loss -= d;
      ref = e;
    }
  }
  return { gain: Math.round(gain), loss: Math.round(loss) };
}

/** Maakt van een lijst punten (met optionele hoogte) een PlannedRoute. */
export function buildRoute(points: number[][], waypoints: LngLat[]): PlannedRoute {
  const coords: LngLat[] = [];
  const elevation_m: (number | null)[] = [];
  const distance_along_m: number[] = [];
  let total = 0;
  for (const p of points) {
    const c: LngLat = [p[0], p[1]];
    const prev = coords[coords.length - 1];
    if (prev) {
      const d = haversine(prev, c);
      if (d === 0) continue; // dubbele punten op knooppunten
      total += d;
    }
    coords.push(c);
    elevation_m.push(p.length > 2 && Number.isFinite(p[2]) ? p[2] : null);
    distance_along_m.push(total);
  }
  const { gain, loss } = climb(elevation_m);
  return {
    coords,
    elevation_m,
    distance_along_m,
    distance_m: total,
    elevation_gain_m: gain,
    elevation_loss_m: loss,
    waypoints,
  };
}

/** Leest het GeoJSON-antwoord van BRouter. */
export function parseBrouter(json: unknown, waypoints: LngLat[]): PlannedRoute {
  const f = (json as { features?: { geometry?: { type?: string; coordinates?: number[][] } }[] })?.features?.[0];
  const pts = f?.geometry?.type === "LineString" ? f.geometry.coordinates : undefined;
  if (!pts || pts.length < 2) throw new Error("Router gaf geen route terug");
  return buildRoute(pts, waypoints);
}

export type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

/** Route langs de gegeven punten (minimaal 2). */
export async function routeVia(points: LngLat[], profile: PlanProfile, fetcher: Fetcher): Promise<PlannedRoute> {
  if (points.length < 2) throw new Error("Minimaal twee punten nodig");
  const res = await fetcher(brouterUrl(points, profile));
  const body = await res.text();
  if (!res.ok) throw new Error(brouterError(body, res.status));
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new Error(brouterError(body, res.status));
  }
  return parseBrouter(json, points);
}

function brouterError(body: string, status: number): string {
  const msg = body.trim().slice(0, 200);
  if (/not mapped|position not mapped|not found/i.test(msg))
    return "Een punt ligt te ver van een weg of pad. Klik dichter bij een weg.";
  return `Route berekenen mislukt (${status})${msg ? `: ${msg}` : ""}`;
}

/** Punt op afstand (m) en koers (graden, 0 = noord) vanaf een punt. */
export function destination([x, y]: LngLat, distM: number, bearingDeg: number): LngLat {
  const R = 6371008.8;
  const r = Math.PI / 180;
  const b = bearingDeg * r;
  const d = distM / R;
  const lat1 = y * r;
  const lng1 = x * r;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(b));
  const lng2 = lng1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return [lng2 / r, lat2 / r];
}

/**
 * Tussenpunten voor een rondje: de start ligt op een cirkel, de andere punten
 * verdeeld over die cirkel. `direction` is de koers van start naar het midden.
 */
export function loopWaypoints(start: LngLat, lengthM: number, direction: number, points = 4, roadFactor = 1.3): LngLat[] {
  const radius = lengthM / roadFactor / (2 * Math.PI);
  const center = destination(start, radius, direction);
  const back = (direction + 180) % 360; // koers van midden naar start
  const via: LngLat[] = [];
  for (let k = 1; k < points; k++) via.push(destination(center, radius, back + (k * 360) / points));
  return [start, ...via, start];
}

/**
 * Rondje van ongeveer `lengthM` meter vanaf `start`. Berekent eerst een schatting
 * en past daarna de straal aan tot de afstand binnen 10% zit (max. 3 pogingen).
 */
export async function routeLoop(
  start: LngLat,
  lengthM: number,
  profile: PlanProfile,
  direction: number,
  fetcher: Fetcher,
): Promise<PlannedRoute> {
  let factor = 1.3;
  let best: PlannedRoute | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const route = await routeVia(loopWaypoints(start, lengthM, direction, 4, factor), profile, fetcher);
    if (!best || Math.abs(route.distance_m - lengthM) < Math.abs(best.distance_m - lengthM)) best = route;
    const ratio = route.distance_m / lengthM;
    if (Math.abs(ratio - 1) <= 0.1) break;
    factor *= ratio;
  }
  // De planner bewaart alleen de start; tussenpunten zijn aanpasbaar via 'punten'.
  return best!;
}

function esc(s: string) {
  return s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);
}

/** GPX 1.1 met één track (met hoogte waar bekend). */
export function toGpx(name: string, coords: LngLat[], elevation?: (number | null)[]): string {
  const pts = coords
    .map(([x, y], i) => {
      const e = elevation?.[i];
      return `      <trkpt lat="${y.toFixed(6)}" lon="${x.toFixed(6)}">${e != null ? `<ele>${e.toFixed(1)}</ele>` : ""}</trkpt>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Rondje" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${esc(name)}</name></metadata>
  <trk>
    <name>${esc(name)}</name>
    <trkseg>
${pts}
    </trkseg>
  </trk>
</gpx>
`;
}

/** Bestandsnaam zonder rare tekens. */
export function gpxFilename(name: string): string {
  return `${name.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "route"}.gpx`;
}
