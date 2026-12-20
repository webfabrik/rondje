// Plekken voor Inzichten: startpunten groeperen tot plekken en die een naam geven.
// Pure logica zonder React of Supabase (ook bruikbaar in de latere app en in tests).
import type { Sport } from "./connectors/types.ts";

export interface MapActivity {
  id: string;
  name: string | null;
  sport: Sport;
  start_time: string;
  distance_m: number | null;
  start_lng: number;
  start_lat: number;
  /** Vereenvoudigde lijn [lng, lat][] of null (alleen een startpunt). */
  coords: [number, number][] | null;
}

export interface Place {
  /** Middelpunt van de startpunten. */
  lng: number;
  lat: number;
  /** Straal (m) waarbinnen alle startpunten van deze plek liggen, minstens 1 km. */
  radius_m: number;
  /** Naam uit de activiteitnamen (Garmin: "Noordwijk Hardlopen"), anders null. */
  name: string | null;
  activities: number;
  distance_m: number;
  sports: Sport[];
  first: string;
  last: string;
  ids: string[];
}

/** Afstand in meters tussen twee punten (haversine). */
export function distanceM(lng1: number, lat1: number, lng2: number, lat2: number): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Sportwoorden die Garmin (en wij) achter de plaatsnaam zetten, langste eerst.
const SPORT_SUFFIXES = [
  "gravel/unpaved cycling", "open water swimming", "treadmill running", "indoor cycling", "mountain biking",
  "gravel cycling", "road cycling", "trail running", "virtual ride", "pool swim", "mountainbiken", "wielrennen",
  "hardlopen", "wandelen", "fietsen", "running", "cycling", "walking", "hiking", "swimming", "zwemmen", "lopen",
  "biking", "gravel", "ride", "run", "walk",
];
// Standaardnamen zonder plaats ("Afternoon Ride", "Ochtendrit").
const NO_PLACE = /^(morning|afternoon|evening|lunch|night|ochtend|middag|avond|nacht)\b/i;

/** Plaatsnaam uit een activiteitnaam als "Noordwijk Road Cycling" → "Noordwijk", anders null. */
export function placeFromName(name: string | null | undefined): string | null {
  const n = name?.trim().replace(/\s+/g, " ");
  if (!n || NO_PLACE.test(n)) return null;
  const lower = n.toLowerCase();
  for (const s of SPORT_SUFFIXES) {
    if (lower.endsWith(` ${s}`)) {
      const place = n.slice(0, n.length - s.length - 1).replace(/[\s\-–:]+$/, "").trim();
      // Plaatsnamen zijn kort en beginnen met een letter of apostrof ('s-Hertogenbosch).
      if (place.length >= 2 && place.length <= 40 && /^[\p{L}']/u.test(place) && !NO_PLACE.test(place)) return place;
      return null;
    }
  }
  return null;
}

/**
 * Groepeer startpunten tot plekken: een startpunt hoort bij de dichtstbijzijnde plek binnen `radius` meter,
 * anders begint het een nieuwe plek. Grootste plekken eerst.
 */
export function clusterPlaces(acts: MapActivity[], radius = 3000): Place[] {
  type C = { lng: number; lat: number; items: MapActivity[] };
  const clusters: C[] = [];
  const sorted = [...acts].sort((a, b) => a.start_time.localeCompare(b.start_time));
  for (const a of sorted) {
    let best: C | null = null;
    let bestD = radius;
    for (const c of clusters) {
      const d = distanceM(a.start_lng, a.start_lat, c.lng, c.lat);
      if (d <= bestD) {
        best = c;
        bestD = d;
      }
    }
    if (!best) {
      clusters.push({ lng: a.start_lng, lat: a.start_lat, items: [a] });
      continue;
    }
    best.items.push(a);
    const n = best.items.length;
    best.lng += (a.start_lng - best.lng) / n;
    best.lat += (a.start_lat - best.lat) / n;
  }

  const named = clusters.map((c) => ({ ...c, name: commonName(c.items) }));

  // Zelfde plaatsnaam vlakbij (een start net buiten de straal, bv. aan de rand van het dorp): één plek.
  const merged: typeof named = [];
  for (const c of [...named].sort((a, b) => b.items.length - a.items.length)) {
    const same = c.name
      ? merged.find((m) => m.name === c.name && distanceM(m.lng, m.lat, c.lng, c.lat) <= SAME_NAME_KM * 1000)
      : undefined;
    if (!same) {
      merged.push(c);
      continue;
    }
    const n = same.items.length + c.items.length;
    same.lng = (same.lng * same.items.length + c.lng * c.items.length) / n;
    same.lat = (same.lat * same.items.length + c.lat * c.items.length) / n;
    same.items = [...same.items, ...c.items].sort((a, b) => a.start_time.localeCompare(b.start_time));
  }

  return merged
    .map((c): Place => {
      const sportCount = new Map<Sport, number>();
      for (const a of c.items) sportCount.set(a.sport, (sportCount.get(a.sport) ?? 0) + 1);
      const r = Math.max(...c.items.map((a) => distanceM(a.start_lng, a.start_lat, c.lng, c.lat)));
      return {
        lng: c.lng,
        lat: c.lat,
        radius_m: Math.max(1000, Math.ceil((r + 100) / 100) * 100),
        name: c.name,
        activities: c.items.length,
        distance_m: c.items.reduce((s, a) => s + (a.distance_m ?? 0), 0),
        sports: [...sportCount.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s),
        first: c.items[0].start_time,
        last: c.items[c.items.length - 1].start_time,
        ids: c.items.map((a) => a.id),
      };
    })
    .sort((a, b) => b.activities - a.activities || b.last.localeCompare(a.last));
}

/** Plekken met dezelfde naam binnen deze afstand (km) worden samengevoegd. */
const SAME_NAME_KM = 15;

/** Meest gebruikte plaatsnaam in de activiteitnamen van een plek. */
function commonName(items: MapActivity[]): string | null {
  const names = new Map<string, number>();
  for (const a of items) {
    const p = placeFromName(a.name);
    if (p) names.set(p, (names.get(p) ?? 0) + 1);
  }
  return [...names.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
}

/** Plek waar je het vaakst start ("thuis"): de grootste. */
export function homePlace(places: Place[]): Place | null {
  return places[0] ?? null;
}

/** Afstand (m) van de verste plek tot thuis. */
export function farthestFromHome(places: Place[]): { place: Place; distance_m: number } | null {
  const home = homePlace(places);
  if (!home) return null;
  let best: { place: Place; distance_m: number } | null = null;
  for (const p of places) {
    const d = distanceM(home.lng, home.lat, p.lng, p.lat);
    if (!best || d > best.distance_m) best = { place: p, distance_m: d };
  }
  return best && best.distance_m > 0 ? best : null;
}

/** "52,2412° N, 4,4401° O" als er geen naam is. */
export function coordLabel(lng: number, lat: number): string {
  const f = (v: number) => Math.abs(v).toLocaleString("nl-NL", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  return `${f(lat)}° ${lat >= 0 ? "N" : "Z"}, ${f(lng)}° ${lng >= 0 ? "O" : "W"}`;
}
