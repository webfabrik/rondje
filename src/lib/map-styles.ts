// Achtergrondkaarten voor de kaarten in Rondje (ADR 0022).
// Standaard = vectorkaart "Liberty" van OpenFreeMap (gratis, geen sleutel, geen limiet).
// De andere achtergronden zijn gratis rastertegels die over de vectorkaart heen komen.
import type { Map as MlMap, StyleSpecification, RasterSourceSpecification } from "maplibre-gl";

const OSM_ATTR = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-bijdragers';

export const BASEMAPS = {
  standaard: {
    label: "Standaard",
    source: null,
  },
  fiets: {
    label: "Fietskaart",
    source: {
      type: "raster",
      tiles: ["a", "b", "c"].map((s) => `https://${s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png`),
      tileSize: 256,
      maxzoom: 20,
      attribution: `<a href="https://www.cyclosm.org">CyclOSM</a> · ${OSM_ATTR}`,
    },
  },
  topo: {
    label: "Hoogtelijnen",
    source: {
      type: "raster",
      tiles: ["a", "b", "c"].map((s) => `https://${s}.tile.opentopomap.org/{z}/{x}/{y}.png`),
      tileSize: 256,
      maxzoom: 17,
      attribution: `<a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA) · ${OSM_ATTR}`,
    },
  },
  luchtfoto: {
    label: "Luchtfoto (NL)",
    source: {
      type: "raster",
      tiles: ["https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg"],
      tileSize: 256,
      minzoom: 6,
      maxzoom: 19,
      attribution: '<a href="https://www.pdok.nl">PDOK</a> Luchtfoto',
    },
  },
} satisfies Record<string, { label: string; source: RasterSourceSpecification | null }>;
export type Basemap = keyof typeof BASEMAPS;
export const isBasemap = (x: unknown): x is Basemap => typeof x === "string" && x in BASEMAPS;

export const OVERLAYS = {
  fietsroutes: {
    label: "Fietsroutes en knooppunten",
    source: {
      type: "raster",
      tiles: ["https://tile.waymarkedtrails.org/cycling/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 18,
      attribution: '<a href="https://waymarkedtrails.org">Waymarked Trails</a>',
    },
  },
  wandelroutes: {
    label: "Wandel- en looproutes",
    source: {
      type: "raster",
      tiles: ["https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 18,
      attribution: '<a href="https://waymarkedtrails.org">Waymarked Trails</a>',
    },
  },
} satisfies Record<string, { label: string; source: RasterSourceSpecification }>;
export type Overlay = keyof typeof OVERLAYS;
export const isOverlay = (x: unknown): x is Overlay => typeof x === "string" && x in OVERLAYS;

/** Vectorstijl van de standaardkaart. */
export const VECTOR_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

/** Noodstijl met OSM-rastertegels, voor als OpenFreeMap niet bereikbaar is. */
export const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    base: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
      attribution: OSM_ATTR,
    },
  },
  layers: [{ id: "osm", type: "raster", source: "base" }],
};

/**
 * Startstijl van een kaart: altijd de vectorkaart, zodat elke kaart hetzelfde begint en
 * `applyBasemap` er een rasterachtergrond overheen kan leggen.
 */
export function baseStyle(): string {
  return VECTOR_STYLE_URL;
}

/** Valt terug op OSM-rastertegels als de vectorstijl niet laadt; anders verschijnt er niets (ook geen route). */
export function withFallback(map: MlMap) {
  let done = false;
  map.once("load", () => (done = true));
  map.on("error", () => {
    if (done || map.isStyleLoaded()) return;
    done = true;
    map.setStyle(FALLBACK_STYLE);
  });
  return map;
}

const styleHidden = new WeakMap<MlMap, Set<string>>();

/** Lagen van de vectorkaart: alles onder de eerste eigen laag (`beforeId`). */
function vectorLayerIds(map: MlMap, beforeId?: string) {
  const ids: string[] = [];
  for (const l of map.getStyle().layers) {
    if (l.id === beforeId) break;
    if (l.id !== "base" && l.id !== "overlay") ids.push(l.id);
  }
  return ids;
}

/** Wissel achtergrond en overlay op een bestaande kaart, onder de eigen lagen (vanaf `beforeId`). */
export function applyBasemap(
  map: MlMap,
  base: Basemap,
  overlay: Overlay | null,
  beforeId?: string,
) {
  const before = beforeId && map.getLayer(beforeId) ? beforeId : undefined;
  for (const id of ["overlay", "base"]) {
    if (map.getLayer(id)) map.removeLayer(id);
    if (map.getSource(id)) map.removeSource(id);
  }
  const source = BASEMAPS[base].source;
  // Vectorlagen verbergen onder een rasterachtergrond: scheelt tegels laden en tekenen.
  // Lagen die de stijl zelf al verborg, blijven verborgen.
  let hidden = styleHidden.get(map);
  if (!hidden) {
    hidden = new Set(map.getStyle().layers.filter((l) => l.layout && "visibility" in l.layout && l.layout.visibility === "none").map((l) => l.id));
    styleHidden.set(map, hidden);
  }
  for (const id of vectorLayerIds(map, before)) map.setLayoutProperty(id, "visibility", source || hidden.has(id) ? "none" : "visible");
  if (source) {
    map.addSource("base", source);
    map.addLayer({ id: "base", type: "raster", source: "base" }, before);
  }
  if (overlay) {
    map.addSource("overlay", OVERLAYS[overlay].source);
    map.addLayer({ id: "overlay", type: "raster", source: "overlay", paint: { "raster-opacity": 0.85 } }, before);
  }
}
