// Achtergrondkaart van het deelkaartje (ADR 0022). next/og kan geen MapLibre draaien, dus we halen
// de vectortegels van OpenFreeMap zelf op en tekenen water, groen en wegen als SVG-paden in de
// kleuren van Rondje. Lukt dat niet, dan krijgt het kaartje gewoon geen kaart (alleen de route).
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import type { MapView } from "./share";

import type { CardTheme } from "./share-card-formats";

export type { CardTheme };

export interface MapPalette {
  bg: string;
  green: string;
  water: string;
  minor: string;
  major: string;
}

export const MAP_PALETTES: Record<CardTheme, MapPalette> = {
  donker: { bg: "#111113", green: "#141b16", water: "#1b2430", minor: "#26262b", major: "#3a3a41" },
  licht: { bg: "#f4f4f2", green: "#e2ead9", water: "#cddff0", minor: "#e4e4e7", major: "#d4d4d8" },
};

export type MapLayerKey = "green" | "water" | "waterway" | "minor" | "major";
/** Volgorde van tekenen, van onder naar boven. */
export const MAP_LAYER_KEYS: MapLayerKey[] = ["green", "water", "waterway", "minor", "major"];

/**
 * Eén tegel van de kaart: per laag alle vormen in één pad, plus het vak (in px) waarop de tegel
 * wordt afgesneden. Tegels hebben een rand met overlap; zonder afsnijden zie je naden.
 */
export interface MapTile {
  clip: { x: number; y: number; w: number; h: number };
  paths: Record<MapLayerKey, string>;
}

const TILEJSON = "https://tiles.openfreemap.org/planet";
const MAX_TILE_ZOOM = 14; // OpenFreeMap levert tot z14, daarboven schalen we op
const MAX_TILES = 16;

export interface Tile {
  z: number;
  x: number;
  y: number;
}

/** Tegels die het hele kaartje (w × h px) bedekken, op een zoom die genoeg detail geeft. */
export function tilesFor(view: MapView, w: number, h: number): Tile[] {
  let z = Math.max(0, Math.min(MAX_TILE_ZOOM, Math.round(view.zoom)));
  for (;;) {
    const n = 2 ** z;
    const t = (px: number, o: number) => Math.floor(((px - o) / view.scale) * n);
    const [x0, x1] = [Math.max(0, t(0, view.ox)), Math.min(n - 1, t(w, view.ox))];
    const [y0, y1] = [Math.max(0, t(0, view.oy)), Math.min(n - 1, t(h, view.oy))];
    if ((x1 - x0 + 1) * (y1 - y0 + 1) <= MAX_TILES || z === 0) {
      const out: Tile[] = [];
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push({ z, x, y });
      return out;
    }
    z--;
  }
}

const GREEN = new Set(["wood", "grass", "farmland"]);
const MINOR = new Set(["minor", "service", "tertiary", "path", "track"]);
const MAJOR = new Set(["motorway", "trunk", "primary", "secondary"]);

/** Welke kaartlaag een object uit de tegel wordt, of null als we het niet tekenen. */
export function layerOf(source: string, cls: unknown): MapLayerKey | null {
  if (source === "water") return "water";
  if (source === "waterway") return "waterway";
  if (source === "park") return "green";
  if (source === "landcover") return GREEN.has(String(cls)) ? "green" : null;
  if (source === "transportation") return MAJOR.has(String(cls)) ? "major" : MINOR.has(String(cls)) ? "minor" : null;
  return null;
}

const SOURCES = ["landcover", "park", "water", "waterway", "transportation"];

/** Vak van een tegel in pixels van het kaartje. */
export function tileBox(tile: Tile, view: MapView) {
  const n = 2 ** tile.z;
  const size = view.scale / n;
  return { x: (tile.x / n) * view.scale + view.ox, y: (tile.y / n) * view.scale + view.oy, w: size, h: size };
}

/** Teken één tegel als SVG-paden (pixels van het kaartje, w × h). */
export function drawTile(data: ArrayBuffer | Uint8Array, tile: Tile, view: MapView, w: number, h: number): MapTile {
  const out: Record<MapLayerKey, string[]> = { green: [], water: [], waterway: [], minor: [], major: [] };
  const vt = new VectorTile(new PbfReader(data));
  const n = 2 ** tile.z;
  const m = 8; // marge buiten het kaartje, zodat lijnen niet aan de rand stoppen
  for (const name of SOURCES) {
    const layer = vt.layers[name];
    if (!layer) continue;
    const k = view.scale / (n * layer.extent);
    const ox = (tile.x / n) * view.scale + view.ox;
    const oy = (tile.y / n) * view.scale + view.oy;
    for (let i = 0; i < layer.length; i++) {
      const f = layer.feature(i);
      const key = layerOf(name, f.properties.class);
      if (!key) continue;
      const polygon = f.type === 3;
      if (polygon !== (key === "green" || key === "water")) continue;
      const [bx0, by0, bx1, by1] = f.bbox();
      if (bx1 * k + ox < -m || bx0 * k + ox > w + m || by1 * k + oy < -m || by0 * k + oy > h + m) continue;
      let d = "";
      for (const ring of f.loadGeometry()) {
        let px = NaN;
        let py = NaN;
        let part = "";
        let pts = 0;
        for (const p of ring) {
          const x = p.x * k + ox;
          const y = p.y * k + oy;
          // Punten dichter dan ~1 px op elkaar voegen niets toe
          if (pts > 0 && Math.abs(x - px) < 1 && Math.abs(y - py) < 1) continue;
          part += `${pts ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
          px = x;
          py = y;
          pts++;
        }
        if (pts >= (polygon ? 3 : 2)) d += polygon ? `${part}Z` : part;
      }
      if (d) out[key].push(d);
    }
  }
  const b = tileBox(tile, view);
  return {
    // Een halve pixel overlap tegen naden door anti-aliasing
    clip: { x: b.x - 0.5, y: b.y - 0.5, w: b.w + 1, h: b.h + 1 },
    paths: Object.fromEntries(MAP_LAYER_KEYS.map((k) => [k, out[k].join("")])) as Record<MapLayerKey, string>,
  };
}

let tileUrl: Promise<string> | null = null;
function tileTemplate() {
  tileUrl ??= fetch(TILEJSON, { signal: AbortSignal.timeout(4000) })
    .then((r) => r.json() as Promise<{ tiles: string[] }>)
    .then((j) => j.tiles[0])
    .catch((e) => {
      tileUrl = null;
      throw e;
    });
  return tileUrl;
}

/** Haalt de tegels op en tekent ze, of null als er geen kaart is. */
export async function loadMapTiles(view: MapView, w: number, h: number): Promise<MapTile[] | null> {
  try {
    const tpl = await tileTemplate();
    const out: MapTile[] = [];
    const tiles = tilesFor(view, w, h);
    const results = await Promise.allSettled(
      tiles.map(async (t) => {
        const url = tpl.replace("{z}", String(t.z)).replace("{x}", String(t.x)).replace("{y}", String(t.y));
        const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
        if (!r.ok) throw new Error(`tegel ${r.status}`);
        return { t, data: await r.arrayBuffer() };
      }),
    );
    for (const res of results) if (res.status === "fulfilled") out.push(drawTile(res.value.data, res.value.t, view, w, h));
    return out.length ? out : null;
  } catch {
    return null;
  }
}
