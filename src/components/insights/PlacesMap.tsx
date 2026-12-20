"use client";
import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import type { Sport } from "@/lib/connectors/types";
import type { MapActivity, Place } from "@/lib/places";

maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

type Bounds = [number, number, number, number];

/** Lijnkleur per sport, gelijk aan de tint van de sporticonen. Lopen volgt de merkkleur. */
function sportColors(): Record<Sport, string> {
  const brand = getComputedStyle(document.documentElement).getPropertyValue("--color-brand-600").trim() || "#ed4006";
  return { run: brand, ride: "#0284c7", walk: "#059669", hike: "#4d7c0f", swim: "#0891b2", other: "#7c3aed" };
}

/**
 * Kaart met al je routes over elkaar: hoe vaker je ergens kwam, hoe donkerder de lijn.
 * Bolletjes = plekken waar je start (groter = vaker). Klik op een lijn voor de activiteit.
 */
export function PlacesMap({
  acts,
  places,
  selected,
  onSelect,
}: {
  acts: MapActivity[];
  places: Place[];
  selected: Place | null;
  onSelect: (p: Place) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const ready = useRef(false);
  const pending = useRef<(() => void) | null>(null);
  const onSelectRef = useRef(onSelect);
  const placesRef = useRef(places);
  useEffect(() => {
    onSelectRef.current = onSelect;
    placesRef.current = places;
  });

  // Kaart één keer opbouwen.
  useEffect(() => {
    if (!ref.current) return;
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
        layers: [{ id: "osm", type: "raster", source: "osm", paint: { "raster-saturation": -0.6, "raster-opacity": 0.85 } }],
      },
      center: [5.3, 52.1],
      zoom: 6,
      cooperativeGestures: true,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new maplibregl.FullscreenControl(), "top-right");
    map.on("load", () => {
      const colors = sportColors();
      map.addSource("lines", { type: "geojson", data: empty() });
      map.addSource("places", { type: "geojson", data: empty() });
      map.addLayer({
        id: "lines",
        type: "line",
        source: "lines",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": ["match", ["get", "sport"], ...Object.entries(colors).flat(), "#52525b"] as unknown as string,
          "line-width": ["interpolate", ["linear"], ["zoom"], 6, 1.2, 12, 2.5, 15, 4],
          "line-opacity": 0.4,
        },
      });
      map.addLayer({
        id: "places",
        type: "circle",
        source: "places",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["get", "count"], 1, 4, 10, 7, 100, 12],
          "circle-color": "#18181b",
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2,
          "circle-opacity": 0.85,
        },
      });
      map.on("click", "lines", (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const p = f.properties as { id: string; name: string; date: string };
        const el = document.createElement("div");
        const a = document.createElement("a");
        a.href = `/activiteit/${p.id}`;
        a.textContent = p.name;
        a.style.cssText = "font-weight:600;text-decoration:underline";
        const d = document.createElement("div");
        d.textContent = p.date;
        d.style.cssText = "font-size:12px;color:#71717a";
        el.append(a, d);
        new maplibregl.Popup({ closeButton: false }).setLngLat(e.lngLat).setDOMContent(el).addTo(map);
      });
      map.on("click", "places", (e) => {
        const i = Number(e.features?.[0]?.properties?.index);
        const p = placesRef.current[i];
        if (p) onSelectRef.current(p);
      });
      for (const layer of ["lines", "places"]) {
        map.on("mouseenter", layer, () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", layer, () => (map.getCanvas().style.cursor = ""));
      }
      ready.current = true;
      pending.current?.();
      pending.current = null;
    });
    return () => {
      ready.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Lijnen en plekken bijwerken (ook na een sportfilter).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const update = () => {
      (map.getSource("lines") as maplibregl.GeoJSONSource | undefined)?.setData({
        type: "FeatureCollection",
        features: acts
          .filter((a) => a.coords && a.coords.length >= 2)
          .map((a) => ({
            type: "Feature",
            properties: {
              id: a.id,
              sport: a.sport,
              name: a.name ?? "Activiteit",
              date: new Date(a.start_time).toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric" }),
            },
            geometry: { type: "LineString", coordinates: a.coords! },
          })),
      });
      (map.getSource("places") as maplibregl.GeoJSONSource | undefined)?.setData({
        type: "FeatureCollection",
        features: places.map((p, index) => ({
          type: "Feature",
          properties: { index, count: p.activities },
          geometry: { type: "Point", coordinates: [p.lng, p.lat] },
        })),
      });
      const b = boundsOf(places.length ? places.slice(0, 1).flatMap((p) => linesNear(acts, p)) : acts);
      if (b && !selected) map.fitBounds(b, { padding: 40, maxZoom: 13, duration: 0 });
    };
    if (ready.current) update();
    else pending.current = update;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acts, places]);

  // Gekozen plek: inzoomen op de routes die daar starten.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selected || !ready.current) return;
    const b = boundsOf(linesNear(acts, selected));
    if (b) map.fitBounds(b, { padding: 40, maxZoom: 14, duration: 600 });
    ref.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [selected, acts]);

  return <div ref={ref} className="h-[360px] w-full overflow-hidden rounded-2xl md:h-[520px]" aria-label="Kaart met al je routes" role="region" />;
}

function empty(): GeoJSON.FeatureCollection {
  return { type: "FeatureCollection", features: [] };
}

function linesNear(acts: MapActivity[], p: Place): MapActivity[] {
  const ids = new Set(p.ids);
  return acts.filter((a) => ids.has(a.id));
}

function boundsOf(acts: MapActivity[]): Bounds | null {
  let [w, s, e, n] = [180, 90, -180, -90];
  let any = false;
  for (const a of acts) {
    for (const [x, y] of a.coords ?? [[a.start_lng, a.start_lat]]) {
      any = true;
      w = Math.min(w, x);
      e = Math.max(e, x);
      s = Math.min(s, y);
      n = Math.max(n, y);
    }
  }
  return any ? [w, s, e, n] : null;
}
