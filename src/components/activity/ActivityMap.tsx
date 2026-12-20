"use client";
import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import { ROUTE_CASING, ROUTE_COLOR } from "@/lib/brand";

maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

type LngLat = [number, number];

/**
 * Kaart van een activiteit met een marker die de grafiek volgt (hoverPos)
 * en een gemarkeerd stuk (highlight: posities in coords).
 */
export function ActivityMap({
  coords,
  hoverPos,
  highlight,
}: {
  coords: (LngLat | null)[];
  hoverPos: number | null;
  highlight: [number, number] | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const loaded = useRef(false);
  const line = coords.filter((c): c is LngLat => c != null);

  useEffect(() => {
    if (!ref.current || line.length < 2) return;
    const map = new maplibregl.Map({
      container: ref.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            maxzoom: 19,
            attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-bijdragers',
          },
        },
        layers: [
          { id: "osm", type: "raster", source: "osm", paint: { "raster-saturation": -0.35, "raster-contrast": -0.05 } },
        ],
      },
      bounds: bounds(line),
      fitBoundsOptions: { padding: 40 },
      cooperativeGestures: true,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new maplibregl.FullscreenControl(), "top-right");
    map.on("load", () => {
      const lineFeature = (c: LngLat[]) => ({
        type: "Feature" as const,
        properties: {},
        geometry: { type: "LineString" as const, coordinates: c },
      });
      map.addSource("route", { type: "geojson", data: lineFeature(line) });
      map.addSource("highlight", { type: "geojson", data: lineFeature([]) });
      map.addLayer({
        id: "route-casing",
        type: "line",
        source: "route",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": ROUTE_CASING, "line-width": 7 },
      });
      map.addLayer({
        id: "route",
        type: "line",
        source: "route",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": ROUTE_COLOR, "line-width": 4 },
      });
      map.addLayer({
        id: "highlight",
        type: "line",
        source: "highlight",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#18181b", "line-width": 6 },
      });
      new maplibregl.Marker({ element: dot("#16a34a") }).setLngLat(line[0]).addTo(map);
      new maplibregl.Marker({ element: dot("#18181b", true) }).setLngLat(line[line.length - 1]).addTo(map);
      loaded.current = true;
    });
    return () => {
      loaded.current = false;
      markerRef.current = null;
      map.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coords]);

  // Marker die de grafiek volgt
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const c = hoverPos != null ? nearestCoord(coords, hoverPos) : null;
    if (!c) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) markerRef.current = new maplibregl.Marker({ element: hoverDot() });
    markerRef.current.setLngLat(c).addTo(map);
  }, [hoverPos, coords]);

  // Gemarkeerd stuk (split of beste prestatie)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded.current) return;
    const src = map.getSource("highlight") as maplibregl.GeoJSONSource | undefined;
    const part = highlight ? coords.slice(highlight[0], highlight[1] + 1).filter((c): c is LngLat => c != null) : [];
    src?.setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: part } });
    if (part.length >= 2) map.fitBounds(bounds(part), { padding: 80, maxZoom: 16, duration: 500 });
  }, [highlight, coords]);

  if (line.length < 2) {
    return (
      <div className="card grid h-48 place-items-center text-sm text-zinc-500">Geen GPS-route (bijvoorbeeld binnen getraind).</div>
    );
  }
  return <div ref={ref} className="h-[320px] w-full overflow-hidden rounded-2xl md:h-[440px]" />;
}

function nearestCoord(coords: (LngLat | null)[], pos: number): LngLat | null {
  for (let d = 0; d < 20; d++) {
    if (coords[pos - d]) return coords[pos - d];
    if (coords[pos + d]) return coords[pos + d];
  }
  return null;
}

function dot(color: string, square = false) {
  const el = document.createElement("div");
  el.style.cssText = `width:14px;height:14px;border-radius:${square ? "3px" : "50%"};background:${color};border:3px solid white;box-shadow:0 1px 4px rgba(0,0,0,.35)`;
  return el;
}
function hoverDot() {
  const el = document.createElement("div");
  el.style.cssText =
    `width:18px;height:18px;border-radius:50%;background:${ROUTE_COLOR};border:3px solid ${ROUTE_CASING};box-shadow:0 0 0 6px ${ROUTE_COLOR}40,0 1px 4px rgba(0,0,0,.35);pointer-events:none`;
  return el;
}

function bounds(c: LngLat[]): [number, number, number, number] {
  let [w, s, e, n] = [180, 90, -180, -90];
  for (const [x, y] of c) {
    w = Math.min(w, x);
    e = Math.max(e, x);
    s = Math.min(s, y);
    n = Math.max(n, y);
  }
  return [w, s, e, n];
}
