// Snelle router via OSRM op routing.openstreetmap.de (FOSSGIS, gratis, geen sleutel,
// CORS open). Gemeten vanuit de browser: ~40 ms per stuk, tegen 1,5–9 s bij brouter.de.
// Nadelen: alleen fiets of voet (geen racefiets/gravel/MTB-verschil), geen hoogte en
// geen ondergrond/wegtype. Daarom vooral bedoeld als snelle eerste versie, zie fallback.ts.
// Gebruiksvoorwaarden: https://routing.openstreetmap.de/about.html (redelijk gebruik).
import { haversine, type LngLat, type PlanProfile } from "../routing.ts";
import { NoRouteError, type Leg, type LegRouter } from "../route-editor.ts";

export const OSRM_URL = "https://routing.openstreetmap.de";

/** OSRM-profiel per planner-profiel. */
export const osrmProfile = (p: PlanProfile) => (p === "run" ? "routed-foot" : "routed-bike");

export function osrmUrl(a: LngLat, b: LngLat, profile: PlanProfile, base = OSRM_URL): string {
  const c = ([x, y]: LngLat) => `${x.toFixed(6)},${y.toFixed(6)}`;
  // Let op: OSRM weigert onbekende query-parameters (400).
  return `${base}/${osrmProfile(profile)}/route/v1/driving/${c(a)};${c(b)}?overview=full&geometries=geojson&steps=false`;
}

/** Leest een OSRM-antwoord als één stuk (zonder hoogte en ondergrond). */
export function parseOsrmLeg(json: unknown): Leg {
  const j = json as { code?: string; message?: string; routes?: { geometry?: { coordinates?: number[][] } }[] };
  if (j?.code === "NoRoute" || j?.code === "NoSegment") throw new NoRouteError("Hier loopt geen weg of pad in de buurt.");
  const pts = j?.routes?.[0]?.geometry?.coordinates;
  if (j?.code !== "Ok" || !pts?.length) throw new Error(`Route berekenen mislukt${j?.message ? `: ${j.message}` : ""}`);
  const coords: LngLat[] = pts.map((p) => [p[0], p[1]]);
  if (coords.length === 1) coords.push(coords[0]);
  let distance = 0;
  for (let i = 1; i < coords.length; i++) distance += haversine(coords[i - 1], coords[i]);
  return {
    mode: "route",
    source: "router",
    coords,
    ele: coords.map(() => null),
    surface: coords.map(() => "onbekend"),
    way: coords.map(() => "onbekend"),
    distance_m: distance,
  };
}

type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

export function osrmLegRouter(fetcher: Fetch = (u, i) => fetch(u, i), base = OSRM_URL): LegRouter {
  return async (a, b, profile, signal) => {
    const res = await fetcher(osrmUrl(a, b, profile, base), { signal });
    const body = await res.text();
    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      throw new Error(`Route berekenen mislukt (${res.status})`);
    }
    return parseOsrmLeg(json);
  };
}
