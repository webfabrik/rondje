"use client";
import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";

// De bundler verplaatst MapLibre's web worker; zonder deze regel laadt hij niet
// en tekent de kaart geen lijnen (alleen markers). Kopie: zie scripts in package.json.
maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

/** Route op een OpenStreetMap-kaart (MapLibre + OSM-tegels). */
export function RouteMap({ coords }: { coords: [number, number][] }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current || coords.length < 2) return;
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
        layers: [{ id: "osm", type: "raster", source: "osm" }],
      },
      bounds: bounds(coords),
      fitBoundsOptions: { padding: 30 },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
    map.on("load", () => {
      map.addSource("route", {
        type: "geojson",
        data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } },
      });
      map.addLayer({
        id: "route",
        type: "line",
        source: "route",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#ea580c", "line-width": 4 },
      });
      new maplibregl.Marker({ color: "#16a34a" }).setLngLat(coords[0]).addTo(map);
      new maplibregl.Marker({ color: "#dc2626" }).setLngLat(coords[coords.length - 1]).addTo(map);
    });
    return () => map.remove();
  }, [coords]);

  if (coords.length < 2) return <p className="text-sm text-zinc-500">Geen GPS-route (bijv. binnen getraind).</p>;
  return <div ref={ref} className="h-[420px] w-full overflow-hidden rounded-lg border border-zinc-200" />;
}

function bounds(c: [number, number][]): [number, number, number, number] {
  let [w, s, e, n] = [180, 90, -180, -90];
  for (const [x, y] of c) {
    w = Math.min(w, x);
    e = Math.max(e, x);
    s = Math.min(s, y);
    n = Math.max(n, y);
  }
  return [w, s, e, n];
}
