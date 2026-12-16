// Achtergrondkaarten (gratis rastertegels) voor de kaarten in Rondje.
import type { Map as MlMap, StyleSpecification, RasterSourceSpecification } from "maplibre-gl";

const OSM_ATTR = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-bijdragers';

export const BASEMAPS = {
  standaard: {
    label: "Standaard",
    source: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
      attribution: OSM_ATTR,
    },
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
} satisfies Record<string, { label: string; source: RasterSourceSpecification }>;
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

/** Volledige MapLibre-stijl met één achtergrondkaart. */
export function baseStyle(base: Basemap = "standaard"): StyleSpecification {
  return {
    version: 8,
    sources: { base: BASEMAPS[base].source },
    layers: [{ id: "base", type: "raster", source: "base" }],
  };
}

/** Wissel achtergrond en overlay op een bestaande kaart, onder de eigen lagen. */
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
  map.addSource("base", BASEMAPS[base].source);
  map.addLayer({ id: "base", type: "raster", source: "base" }, before ?? map.getStyle().layers[0]?.id);
  if (overlay) {
    map.addSource("overlay", OVERLAYS[overlay].source);
    map.addLayer({ id: "overlay", type: "raster", source: "overlay", paint: { "raster-opacity": 0.85 } }, before);
  }
}
