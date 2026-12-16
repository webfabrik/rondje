"use client";
// Opgeslagen route bekijken: kaart en hoogteprofiel gekoppeld (hover), plus ondergrond en wegtype.
import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import { SURFACES, WAYTYPES, breakdown, estimateSeconds, fromSaved, maxGradient, mergeLegs, nearestDistance, pointAt, type Surface, type WayType } from "@/lib/route-editor";
import { baseStyle, isBasemap } from "@/lib/map-styles";
import type { LngLat, PlanProfile } from "@/lib/routing";
import { duration } from "@/lib/format";
import { ElevationProfile } from "./ElevationProfile";
import { markerElement, styleMarker } from "./markers";

maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

export function RouteView({
  coords,
  elevations,
  saved,
  profile,
}: {
  coords: LngLat[];
  elevations: (number | null)[] | null;
  saved: unknown;
  profile: PlanProfile;
}) {
  const merged = useMemo(() => mergeLegs(fromSaved(coords, elevations, saved).state), [coords, elevations, saved]);
  const [hoverD, setHoverD] = useState<number | null>(null);
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);

  useEffect(() => {
    if (!el.current || !merged) return;
    const base = window.localStorage.getItem("rondje.basemap");
    const m = new maplibregl.Map({
      container: el.current,
      style: baseStyle(isBasemap(base) ? base : "standaard"),
      bounds: bbox(merged.coords),
      fitBoundsOptions: { padding: 40 },
      attributionControl: { compact: true },
      dragRotate: false,
    });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    m.on("load", () => {
      m.addSource("route", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: merged.coords } } });
      m.addSource("hover", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      m.addLayer({ id: "casing", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#fff", "line-width": 8 } });
      m.addLayer({ id: "route", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#fc4c02", "line-width": 4.5 } });
      m.addLayer({ id: "hit", type: "line", source: "route", paint: { "line-opacity": 0, "line-width": 20 } });
      m.addLayer({ id: "hover", type: "circle", source: "hover", paint: { "circle-radius": 7, "circle-color": "#fc4c02", "circle-stroke-color": "#fff", "circle-stroke-width": 2.5 } });
      const end = merged.coords[merged.coords.length - 1];
      for (const [p, role] of [[end, "end"], [merged.coords[0], "start"]] as const) {
        const e = markerElement();
        e.style.cursor = "default";
        styleMarker(e, role, 0, false);
        new maplibregl.Marker({ element: e }).setLngLat(p).addTo(m);
      }
    });
    m.on("mousemove", "hit", (e) => setHoverD(nearestDistance(merged, [e.lngLat.lng, e.lngLat.lat]).d));
    m.on("mouseleave", "hit", () => setHoverD(null));
    mapRef.current = m;
    return () => {
      m.remove();
      mapRef.current = null;
    };
  }, [merged]);

  useEffect(() => {
    const src = mapRef.current?.getSource("hover") as maplibregl.GeoJSONSource | undefined;
    src?.setData(
      merged && hoverD != null
        ? { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: pointAt(merged, hoverD).p } }
        : { type: "FeatureCollection", features: [] },
    );
  }, [hoverD, merged]);

  if (!merged) return <p className="text-sm text-zinc-500">Deze route heeft geen lijn.</p>;
  const surface = breakdown<Surface>(merged, "surface");
  const way = breakdown<WayType>(merged, "way");
  const known = surface.some((x) => x.key !== "onbekend");
  const g = maxGradient(merged);

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {(
          [
            ["Afstand", `${(merged.distance_m / 1000).toLocaleString("nl-NL", { maximumFractionDigits: 1 })} km`],
            ["Hoogtemeters", `${merged.elevation_gain_m} m`],
            ["Dalen", `${merged.elevation_loss_m} m`],
            ["Geschatte tijd", duration(estimateSeconds(profile, merged.distance_m, merged.elevation_gain_m))],
            ["Steilste stuk", g != null ? `${g.toLocaleString("nl-NL", { maximumFractionDigits: 1 })}%` : "–"],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="rounded-xl border border-zinc-200 bg-white p-3">
            <dt className="text-xs text-zinc-500">{k}</dt>
            <dd className="text-lg font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <div ref={el} className="h-[420px] w-full overflow-hidden rounded-xl border border-zinc-200" />
      <div className="rounded-xl border border-zinc-200 bg-white p-3">
        <ElevationProfile dist={merged.dist} ele={merged.ele} hoverD={hoverD} onHover={setHoverD} className="h-40" />
      </div>
      {known && (
        <div className="grid gap-4 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-2">
          <Bars title="Ondergrond" items={surface} meta={SURFACES} />
          <Bars title="Wegtype" items={way} meta={WAYTYPES} />
        </div>
      )}
    </div>
  );
}

function Bars<K extends string>({ title, items, meta }: { title: string; items: { key: K; m: number; pct: number }[]; meta: Record<K, { label: string; color: string }> }) {
  return (
    <div className="text-sm">
      <p className="mb-1.5 font-medium">{title}</p>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-zinc-100">
        {items.map((x) => (
          <span key={x.key} style={{ width: `${x.pct}%`, background: meta[x.key].color }} />
        ))}
      </div>
      <ul className="mt-2 space-y-1 text-xs text-zinc-600">
        {items.map((x) => (
          <li key={x.key} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: meta[x.key].color }} />
            {meta[x.key].label}
            <span className="ml-auto tabular-nums">
              {(x.m / 1000).toLocaleString("nl-NL", { maximumFractionDigits: 1 })} km · {Math.round(x.pct)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function bbox(c: LngLat[]): [number, number, number, number] {
  let [w, s, e, n] = [180, 90, -180, -90];
  for (const [x, y] of c) {
    w = Math.min(w, x);
    e = Math.max(e, x);
    s = Math.min(s, y);
    n = Math.max(n, y);
  }
  return [w, s, e, n];
}
