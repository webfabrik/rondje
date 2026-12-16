// Hoofdrouter: Valhalla (de engine achter o.a. Stadia Maps), via de gratis server van
// FOSSGIS (valhalla1.openstreetmap.de, geen sleutel, CORS open, redelijk gebruik).
// Gemeten vanuit de browser in NL: ~60 ms voor de route, ~105 ms inclusief hoogte en
// ondergrond/wegtype. Profielen: racefiets (Road), toerfiets (Hybrid), gravel (Cross),
// MTB (Mountain) en lopen (pedestrian).
//
// Eén stuk = drie snelle aanvragen: /route, en daarna tegelijk /height (hoogte per punt)
// en /trace_attributes (ondergrond en wegtype per wegdeel). Falen die laatste twee, dan
// krijg je de route toch, met "onbekend" voor hoogte/ondergrond.
//
// Wil je later garanties (SLA) of meer verkeer: Stadia Maps draait dezelfde Valhalla-API.
// Geef dan base "https://api.stadiamaps.com" en apiKey mee (Stadia beveiligt browsersleutels
// met domeinrestrictie, dus de sleutel mag in de browser staan).
import { haversine, type LngLat, type PlanProfile } from "../routing.ts";
import { NoRouteError, type Leg, type LegRouter, type Surface, type WayType } from "../route-editor.ts";

export const VALHALLA_URL = "https://valhalla1.openstreetmap.de";

/** Hoe ver (m) een punt van de dichtstbijzijnde weg mag liggen. */
export const MAX_SNAP_M = 1000;

type Costing = { costing: "bicycle" | "pedestrian"; costing_options?: Record<string, unknown> };

export function valhallaCosting(p: PlanProfile): Costing {
  if (p === "run") return { costing: "pedestrian" };
  const bicycle_type = { road: "Road", trekking: "Hybrid", gravel: "Cross", mtb: "Mountain" }[p];
  return { costing: "bicycle", costing_options: { bicycle: { bicycle_type } } };
}

/** Decodeert een Google-polyline met precisie 6 (Valhalla) naar [lng, lat]. */
export function decodePolyline6(s: string): LngLat[] {
  const out: LngLat[] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  const next = () => {
    let shift = 0;
    let result = 0;
    let b: number;
    do {
      b = s.charCodeAt(i++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < s.length) {
    lat += next();
    lng += next();
    out.push([lng / 1e6, lat / 1e6]);
  }
  return out;
}

export function classifyValhallaSurface(surface: string | undefined): Surface {
  switch (surface) {
    case "paved_smooth":
    case "paved":
      return "asfalt";
    case "paved_rough":
      return "verhard";
    case "compacted":
    case "gravel":
      return "halfverhard";
    case "dirt":
    case "path":
    case "impassable":
      return "onverhard";
    default:
      return "onbekend";
  }
}

export function classifyValhallaWay(use: string | undefined, roadClass: string | undefined): WayType {
  if (use === "cycleway" || use === "mountain_bike") return "fietspad";
  if (use && /^(footway|sidewalk|pedestrian|steps|pedestrian_crossing|elevator|escalator)$/.test(use)) return "voetpad";
  if (use && /^(track|path|bridleway)$/.test(use)) return "pad";
  if (use === "living_street" || use === "service_road" || use === "driveway" || use === "alley" || use === "parking_aisle")
    return "rustig";
  if (use === "ferry" || use === "rail-ferry") return "weg";
  switch (roadClass) {
    case "motorway":
    case "trunk":
    case "primary":
      return "druk";
    case "secondary":
    case "tertiary":
    case "unclassified":
      return "weg";
    case "residential":
    case "service_other":
      return "rustig";
    default:
      return "onbekend";
  }
}

interface Edge {
  begin_shape_index?: number;
  end_shape_index?: number;
  surface?: string;
  use?: string;
  road_class?: string;
}

/** Bouwt een stuk uit de vorm van de route plus (optioneel) hoogtes en wegdelen. */
export function buildValhallaLeg(coords: LngLat[], heights?: (number | null)[] | null, edges?: Edge[] | null): Leg {
  if (coords.length === 1) coords = [coords[0], coords[0]];
  const n = coords.length;
  const surface: Surface[] = new Array(n).fill("onbekend");
  const way: WayType[] = new Array(n).fill("onbekend");
  for (const e of edges ?? []) {
    const b = e.begin_shape_index ?? 0;
    const end = Math.min(e.end_shape_index ?? b, n - 1);
    const s = classifyValhallaSurface(e.surface);
    const w = classifyValhallaWay(e.use, e.road_class);
    // surface[j] hoort bij het lijnstuk dat in punt j eindigt.
    for (let j = b + 1; j <= end; j++) {
      surface[j] = s;
      way[j] = w;
    }
  }
  const ele = coords.map((_, j) => {
    const h = heights?.[j];
    return typeof h === "number" && Number.isFinite(h) && h > -1000 ? h : null;
  });
  let distance = 0;
  for (let j = 1; j < n; j++) distance += haversine(coords[j - 1], coords[j]);
  return { mode: "route", source: "router", coords, ele, surface, way, distance_m: distance };
}

type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

export interface ValhallaOptions {
  base?: string;
  /** Alleen voor Stadia Maps of een eigen server met sleutel. */
  apiKey?: string;
  fetcher?: Fetch;
}

export function valhallaLegRouter(opts: ValhallaOptions = {}): LegRouter {
  const { base = VALHALLA_URL, apiKey, fetcher = (u, i) => fetch(u, i) } = opts;
  const url = (endpoint: string, body: object) =>
    `${base}/${endpoint}?json=${encodeURIComponent(JSON.stringify(body))}${apiKey ? `&api_key=${encodeURIComponent(apiKey)}` : ""}`;
  const call = async (endpoint: string, body: object, signal?: AbortSignal) => {
    const res = await fetcher(url(endpoint, body), { signal });
    const text = await res.text();
    let json: { error_code?: number; error?: string } & Record<string, unknown>;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error(`Route berekenen mislukt (${res.status})`);
    }
    if (!res.ok || json.error_code) {
      // 171: geen weg in de buurt van een punt; 442/443: geen route mogelijk.
      if (json.error_code === 171 || json.error_code === 442 || json.error_code === 443)
        throw new NoRouteError("Hier loopt geen weg of pad in de buurt.");
      throw new Error(`Route berekenen mislukt (${res.status})${json.error ? `: ${json.error}` : ""}`);
    }
    return json;
  };

  return async (a, b, profile, signal) => {
    const costing = valhallaCosting(profile);
    const route = (await call(
      "route",
      {
        locations: [
          { lon: a[0], lat: a[1] },
          { lon: b[0], lat: b[1] },
        ],
        ...costing,
        directions_type: "none",
        shape_format: "polyline6",
      },
      signal,
    )) as { trip?: { legs?: { shape?: string }[] } };
    const shape = route.trip?.legs?.[0]?.shape;
    if (!shape) throw new Error("Router gaf geen route terug");
    const coords = decodePolyline6(shape);
    // Valhalla zoekt desnoods kilometers ver naar een weg (bv. een veerbootlijn als je
    // in zee klikt). Ligt het begin of eind zo ver weg, dan is er hier geen weg.
    if (coords.length && (haversine(coords[0], a) > MAX_SNAP_M || haversine(coords[coords.length - 1], b) > MAX_SNAP_M))
      throw new NoRouteError("Hier loopt geen weg of pad in de buurt.");

    const [height, attrs] = await Promise.allSettled([
      call("height", { encoded_polyline: shape, shape_format: "polyline6" }, signal),
      call(
        "trace_attributes",
        {
          encoded_polyline: shape,
          shape_format: "polyline6",
          ...costing,
          shape_match: "edge_walk",
          filters: {
            attributes: ["edge.surface", "edge.use", "edge.road_class", "edge.begin_shape_index", "edge.end_shape_index"],
            action: "include",
          },
        },
        signal,
      ),
    ]);
    const heights = height.status === "fulfilled" ? (height.value.height as (number | null)[] | undefined) : null;
    const edges = attrs.status === "fulfilled" ? (attrs.value.edges as Edge[] | undefined) : null;
    return buildValhallaLeg(coords, heights?.length === coords.length ? heights : null, edges);
  };
}
