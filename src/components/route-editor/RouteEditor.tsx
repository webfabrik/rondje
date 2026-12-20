"use client";
// De routebouwer: klik om punten te zetten, sleep punten of de lijn om de route
// aan te passen, met live hoogteprofiel, ondergrond en wegtype.
// De logica zit in src/lib/route-editor.ts; dit bestand is alleen de kaart en de knoppen.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import { ROUTE_CASING, ROUTE_COLOR } from "@/lib/brand";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { saveEditorRoute } from "@/lib/planner-api";
import { PLAN_PROFILES, gpxFilename, toGpx, type LngLat, type PlanProfile } from "@/lib/routing";
import {
  LegCache, NoRouteError, SURFACES, WAYTYPES, addPoint, backToStart, breakdown, commit, endAt,
  estimateSeconds, fillFromCache, generateLoop, gradientColor, gradients, insertPoint, legKey, maxGradient,
  mergeLegs, movePoint, nearestDistance, newHistory, outAndBack, parseGpx, pointAt, redo, removePoint,
  reverseRoute, setLegMode, simplify, splitTrack, startAt, straightLeg, toSaved, undo,
  type EditorState, type History, type LegMode, type MergedRoute, type Surface, type WayType,
} from "@/lib/route-editor";
import { BASEMAPS, OVERLAYS, applyBasemap, baseStyle, isBasemap, isOverlay, withFallback, type Basemap, type Overlay } from "@/lib/map-styles";
import { duration } from "@/lib/format";
import { fallbackLegRouter } from "@/lib/routers/fallback";
import { osrmLegRouter } from "@/lib/routers/osrm";
import { valhallaLegRouter } from "@/lib/routers/valhalla";
import { ElevationProfile } from "./ElevationProfile";
import { Icon, type IconName } from "./icons";
import { markerElement, styleMarker } from "./markers";

maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

const DEFAULT_CENTER: LngLat = [5.387, 52.156]; // midden van Nederland, als niets anders bekend is
const EMPTY_FC: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
type ColorBy = "plain" | "helling" | "ondergrond" | "wegtype";
type Origin = "planner" | "generated" | "gpx";

export interface EditorInitial {
  /** Bestaande route (bewerken). */
  id?: string;
  name?: string;
  profile?: PlanProfile;
  state?: EditorState;
  /** Rondje-generator openen met deze afstand. */
  loopKm?: number;
  workoutId?: string;
  /** Startpunt van je laatste activiteit: kaartmidden voor een nieuwe route zonder locatie. */
  homeCenter?: LngLat | null;
  /** Getekend voor een handmatige activiteit: na opslaan terug naar /activiteit/nieuw met deze route. */
  forActivity?: boolean;
}

/**
 * Eén router + cache voor de hele sessie (ook na navigeren tussen pagina's).
 * Valhalla (FOSSGIS, ~100 ms incl. hoogte en ondergrond) is de hoofdrouter. Is die na
 * 1,5 s niet klaar of faalt hij, dan eerst een OSRM-lijn; komt Valhalla later alsnog,
 * dan vervangt die het stuk (upgrade -> listeners hertekenen).
 */
let sharedCache: LegCache | null = null;
const cacheListeners = new Set<() => void>();
function getCache() {
  sharedCache ??= new LegCache(
    fallbackLegRouter(
      valhallaLegRouter(),
      osrmLegRouter(),
      {
        afterMs: 1500,
        onUpgrade: (a, b, p, leg) => {
          sharedCache?.put(a, b, "route", p, leg);
          cacheListeners.forEach((f) => f());
        },
      },
    ),
  );
  return sharedCache;
}

const LS = {
  get: (k: string) => (typeof window === "undefined" ? null : window.localStorage.getItem(`rondje.${k}`)),
  set: (k: string, v: string) => window.localStorage.setItem(`rondje.${k}`, v),
};

export function RouteEditor({ initial = {} }: { initial?: EditorInitial }) {
  const router = useRouter();
  const cache = getCache();
  const [profile, setProfile] = useState<PlanProfile>(initial.profile ?? "road");
  const [hist, setHist] = useState<History>(() => {
    // Opgeslagen berekende stukken in de cache zetten, zodat ze bij een andere sport opnieuw berekend worden.
    const s = initial.state;
    if (!s) return newHistory();
    const p = initial.profile ?? "road";
    const legs = s.legs.map((l, i) => {
      if (l?.source !== "router") return l;
      cache.put(s.points[i], s.points[i + 1], "route", p, l);
      return null;
    });
    return newHistory({ ...s, legs });
  });
  const [manual, setManual] = useState(false);
  const [colorBy, setColorBy] = useState<ColorBy>("plain");
  const [basemap, setBasemap] = useState<Basemap>("standaard");
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [name, setName] = useState(initial.name ?? "");
  const [hoverD, setHoverD] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ i: number; x: number; y: number } | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [inFlight, setInFlight] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [loopOpen, setLoopOpen] = useState(initial.loopKm != null);
  const [loopKm, setLoopKm] = useState(initial.loopKm ?? 20);
  const [layersOpen, setLayersOpen] = useState(false);
  const [search, setSearch] = useState<{ q: string; results: SearchResult[]; target: number | null; busy: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [origin, setOrigin] = useState<Origin>("planner");
  // Teller i.p.v. boolean: elke nieuwe kaart (ook na terugkeren naar een verborgen pagina) telt op,
  // zodat de effecten hieronder opnieuw tekenen zodra de nieuwe stijl geladen is.
  const [mapGen, setMapGen] = useState(0);
  const [geoAsk, setGeoAsk] = useState(false);

  const present = hist.present;
  // Stukken die nog niet in de toestand staan, komen uit de cache (berekend of rechte lijn).
  const display = useMemo<EditorState>(
    () => ({ ...present, legs: fillFromCache(present, cache, profile) }),
    // tick: cache is bijgewerkt
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [present, profile, tick],
  );
  const merged = useMemo(() => mergeLegs(display), [display]);

  const update = useCallback((f: (s: EditorState) => EditorState) => {
    setHist((h) => commit(h, f(h.present)));
    setDirty(true);
    setMenu(null);
    setError(null);
  }, []);

  // ---------- Kaart ----------
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);
  // Stijl van de huidige kaart geladen? Met cacheComponents verbergt Next een bezochte pagina (React Activity):
  // de kaart wordt dan opgeruimd en bij terugkeer opnieuw gemaakt, terwijl de state (mapGen) blijft staan.
  const styleLoaded = useRef(false);
  const mapReady = mapGen > 0;
  const ref = useRef({ display, merged, manual, menuOpen: false, dragging: -1, justDragged: false, lineDrag: null as LineDrag | null });
  useEffect(() => {
    ref.current.display = display;
    ref.current.merged = merged;
    ref.current.manual = manual;
    ref.current.menuOpen = menu != null || layersOpen;
  });

  useEffect(() => {
    if (!mapEl.current) return;
    const savedBase = LS.get("basemap");
    const savedOverlay = LS.get("overlay");
    const base: Basemap = isBasemap(savedBase) ? savedBase : "standaard";
    const pts = initial.state?.points ?? [];
    const lastView = (() => {
      try {
        return JSON.parse(LS.get("view") ?? "null") as { c: LngLat; z: number } | null;
      } catch {
        return null;
      }
    })();
    const m = new maplibregl.Map({
      container: mapEl.current,
      style: baseStyle(),
      // Nieuwe route: eerst je laatste activiteit, dan waar je de vorige keer was.
      center: (pts.length === 0 ? initial.homeCenter : null) ?? lastView?.c ?? DEFAULT_CENTER,
      zoom: pts.length === 0 && initial.homeCenter ? 13 : (lastView?.z ?? 12),
      ...(pts.length > 1 ? { bounds: bounds(pts), fitBoundsOptions: { padding: 60 } } : {}),
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
    });
    withFallback(m);
    m.touchZoomRotate.disableRotation();
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    m.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true } }), "bottom-right");

    m.on("load", () => {
      for (const id of ["legs", "colored", "hover", "ghost", "preview"]) m.addSource(id, { type: "geojson", data: EMPTY_FC });
      m.addLayer({ id: "route-casing", type: "line", source: "legs", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": ROUTE_CASING, "line-width": 9 } });
      m.addLayer({
        id: "route-line", type: "line", source: "legs", filter: ["all", ["!", ["get", "pending"]], ["!", ["get", "straight"]]],
        layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": ROUTE_COLOR, "line-width": 5 },
      });
      m.addLayer({
        id: "route-dashed", type: "line", source: "legs", filter: ["any", ["get", "pending"], ["get", "straight"]],
        layout: { "line-join": "round" },
        paint: { "line-color": ROUTE_COLOR, "line-width": 4, "line-dasharray": [1.2, 1.2], "line-opacity": ["case", ["get", "pending"], 0.55, 1] },
      });
      m.addLayer({
        id: "route-colored", type: "line", source: "colored", layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": ["get", "color"], "line-width": 5 },
      });
      m.addLayer({ id: "preview", type: "line", source: "preview", paint: { "line-color": "#18181b", "line-width": 2.5, "line-dasharray": [2, 1.5] } });
      m.addLayer({ id: "route-hit", type: "line", source: "legs", paint: { "line-color": "#000", "line-opacity": 0, "line-width": 24 } });
      m.addLayer({ id: "ghost", type: "circle", source: "ghost", paint: { "circle-radius": 6, "circle-color": "#fff", "circle-stroke-color": "#18181b", "circle-stroke-width": 2 } });
      m.addLayer({ id: "hover", type: "circle", source: "hover", paint: { "circle-radius": 7, "circle-color": ROUTE_COLOR, "circle-stroke-color": ROUTE_CASING, "circle-stroke-width": 2.5 } });
      applyBasemap(m, base, isOverlay(savedOverlay) ? savedOverlay : null, "route-casing");
      setBasemap(base);
      setOverlay(isOverlay(savedOverlay) ? savedOverlay : null);
      styleLoaded.current = true;
      setMapGen((g) => g + 1);
    });

    const ptOf = (e: { lngLat: maplibregl.LngLat }): LngLat => [e.lngLat.lng, e.lngLat.lat];

    m.on("click", (e) => {
      const r = ref.current;
      if (r.justDragged) return;
      if (r.menuOpen) {
        setMenu(null);
        setLayersOpen(false);
        return;
      }
      setSelected(null);
      const p = ptOf(e);
      setHist((h) => commit(h, addPoint(h.present, p, r.manual ? "straight" : "route")));
      setDirty(true);
      setError(null);
    });

    // Lijn vastpakken en slepen = nieuw punt invoegen (zoals bij Strava).
    // We vangen de muis/vinger af vóór MapLibre (capture op de container), anders
    // begint MapLibre de kaart te verschuiven.
    const container = mapEl.current;
    if (!container) return;
    const toMap = (clientX: number, clientY: number) => {
      const r = container.getBoundingClientRect();
      const pt = new maplibregl.Point(clientX - r.left, clientY - r.top);
      return { pt, ll: m.unproject(pt) };
    };
    const onDown = (ev: MouseEvent | TouchEvent) => {
      if ("touches" in ev && ev.touches.length > 1) return;
      if ((ev.target as HTMLElement).closest(".maplibregl-marker, .maplibregl-ctrl")) return;
      if ("button" in ev && ev.button !== 0) return;
      const r = ref.current;
      if (!r.merged || !m.getLayer("route-hit")) return;
      const c = "touches" in ev ? ev.touches[0] : ev;
      const { pt, ll } = toMap(c.clientX, c.clientY);
      const tol = "touches" in ev ? 14 : 8;
      const hit = m.queryRenderedFeatures([[pt.x - tol, pt.y - tol], [pt.x + tol, pt.y + tol]], { layers: ["route-hit"] });
      if (!hit.length) return;
      const { d } = nearestDistance(r.merged, [ll.lng, ll.lat]);
      const leg = r.merged.legOf[pointAt(r.merged, d).j];
      if (leg == null) return;
      ev.stopPropagation();
      if (ev.cancelable) ev.preventDefault();
      r.lineDrag = { leg, x: pt.x, y: pt.y, moved: false };
      const move = (e2: MouseEvent | TouchEvent) => {
        const ld = ref.current.lineDrag;
        if (!ld) return;
        const c2 = "touches" in e2 ? e2.touches[0] : e2;
        if (!c2) return;
        const q = toMap(c2.clientX, c2.clientY);
        if (!ld.moved && Math.hypot(q.pt.x - ld.x, q.pt.y - ld.y) < 5) return;
        if (e2.cancelable) e2.preventDefault();
        ld.moved = true;
        const p: LngLat = [q.ll.lng, q.ll.lat];
        const pts = ref.current.display.points;
        setGeo(m, "preview", line([pts[ld.leg], p, pts[ld.leg + 1]]));
        setGeo(m, "ghost", point(p));
        ld.last = p;
        m.getCanvas().style.cursor = "grabbing";
      };
      const up = () => {
        window.removeEventListener("mousemove", move);
        window.removeEventListener("touchmove", move);
        window.removeEventListener("mouseup", up);
        window.removeEventListener("touchend", up);
        window.removeEventListener("touchcancel", up);
        const ld = ref.current.lineDrag;
        ref.current.lineDrag = null;
        setGeo(m, "preview", EMPTY_FC);
        setGeo(m, "ghost", EMPTY_FC);
        m.getCanvas().style.cursor = "";
        if (!ld?.moved || !ld.last) return;
        const p = ld.last;
        setHist((h) => commit(h, insertPoint(h.present, ld.leg, p)));
        setDirty(true);
      };
      window.addEventListener("mousemove", move);
      window.addEventListener("touchmove", move, { passive: false });
      window.addEventListener("mouseup", up);
      window.addEventListener("touchend", up);
      window.addEventListener("touchcancel", up);
    };
    container.addEventListener("mousedown", onDown, true);
    container.addEventListener("touchstart", onDown, { capture: true, passive: false });

    let raf = 0;
    const onMove = (e: maplibregl.MapMouseEvent) => {
      const r = ref.current;
      if (r.lineDrag) return;
      if (r.dragging >= 0 || !r.merged) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const hits = m.queryRenderedFeatures(
          [[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]],
          { layers: ["route-hit"] },
        );
        if (hits.length && ref.current.merged) {
          const { d } = nearestDistance(ref.current.merged, ptOf(e));
          setHoverD(d);
          setGeo(m, "ghost", point(pointAt(ref.current.merged, d).p));
          m.getCanvas().style.cursor = "grab";
        } else {
          setGeo(m, "ghost", EMPTY_FC);
          m.getCanvas().style.cursor = "";
          setHoverD((h) => (h == null ? h : null));
        }
      });
    };
    m.on("mousemove", onMove);

    m.on("movestart", () => setMenu(null));
    m.on("moveend", () => {
      const c = m.getCenter();
      LS.set("view", JSON.stringify({ c: [c.lng, c.lat], z: m.getZoom() }));
    });

    mapRef.current = m;
    return () => {
      cancelAnimationFrame(raf);
      container.removeEventListener("mousedown", onDown, true);
      container.removeEventListener("touchstart", onDown, true);
      markers.current.forEach((mk) => mk.remove());
      markers.current = [];
      styleLoaded.current = false;
      m.remove();
      mapRef.current = null;
    };
    // De kaart wordt één keer opgezet; latere waarden lopen via `ref`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Achtergrondkaart wisselen
  useEffect(() => {
    // Alleen met geladen stijl, anders gooit MapLibre "Style is not done loading".
    const m = styleLoaded.current ? mapRef.current : null;
    if (!m) return;
    applyBasemap(m, basemap, overlay, "route-casing");
    LS.set("basemap", basemap);
    LS.set("overlay", overlay ?? "");
  }, [basemap, overlay, mapGen]);

  // Route tekenen
  useEffect(() => {
    // Alleen met geladen stijl, anders gooit MapLibre "Style is not done loading".
    const m = styleLoaded.current ? mapRef.current : null;
    if (!m) return;
    const features: GeoJSON.Feature[] = display.points.slice(0, -1).map((a, i) => {
      const leg = display.legs[i] ?? straightLeg(a, display.points[i + 1]);
      return {
        type: "Feature",
        properties: { leg: i, pending: !display.legs[i], straight: display.modes[i] === "straight" || leg.source === "straight" },
        geometry: { type: "LineString", coordinates: leg.coords },
      };
    });
    setGeo(m, "legs", { type: "FeatureCollection", features });
    setGeo(m, "colored", merged && colorBy !== "plain" ? coloredSegments(merged, colorBy) : EMPTY_FC);
  }, [display, merged, colorBy, mapGen]);

  // Punt op de kaart bij hover in het hoogteprofiel
  useEffect(() => {
    // Alleen met geladen stijl, anders gooit MapLibre "Style is not done loading".
    const m = styleLoaded.current ? mapRef.current : null;
    if (!m) return;
    setGeo(m, "hover", merged && hoverD != null ? point(pointAt(merged, hoverD).p) : EMPTY_FC);
  }, [hoverD, merged, mapGen]);

  // Markers bijwerken (hergebruiken, zodat slepen niet onderbroken wordt)
  useEffect(() => {
    const m = mapRef.current;
    if (!m) return;
    const pts = display.points;
    const n = pts.length;
    while (markers.current.length > n) markers.current.pop()!.remove();
    pts.forEach((p, i) => {
      let mk = markers.current[i];
      if (!mk) {
        const el = markerElement();
        mk = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(p).addTo(m);
        const idx = () => markers.current.indexOf(mk);
        el.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (ref.current.justDragged) return;
          const j = idx();
          const pos = m.project(mk.getLngLat());
          setSelected(j);
          setMenu({ i: j, x: pos.x, y: pos.y });
        });
        mk.on("dragstart", () => {
          ref.current.dragging = idx();
          setMenu(null);
        });
        mk.on("drag", () => {
          const j = idx();
          const q = mk.getLngLat();
          const pp = ref.current.display.points;
          const nb = [pp[j - 1], [q.lng, q.lat] as LngLat, pp[j + 1]].filter(Boolean) as LngLat[];
          setGeo(m, "preview", line(nb));
        });
        mk.on("dragend", () => {
          const j = idx();
          const q = mk.getLngLat();
          ref.current.dragging = -1;
          ref.current.justDragged = true;
          setTimeout(() => (ref.current.justDragged = false), 50);
          setGeo(m, "preview", EMPTY_FC);
          setHist((h) => commit(h, movePoint(h.present, j, [q.lng, q.lat])));
          setDirty(true);
        });
        markers.current[i] = mk;
      }
      if (ref.current.dragging !== i) {
        // Toon het punt waar de route echt langskomt (op de weg).
        const snapped = merged && display.legs[Math.max(0, i - 1)] ? merged.coords[merged.idx[i]] : undefined;
        mk.setLngLat(snapped ?? p);
      }
      const role = i === 0 ? "start" : i === n - 1 ? "end" : "via";
      styleMarker(mk.getElement(), role, i, selected === i);
    });
  }, [display, merged, selected]);

  // ---------- Locatie ----------
  // Nieuwe route: met toestemming starten op je huidige locatie. Eén keer vragen; "nee" onthouden.
  const locate = useCallback(() => {
    setGeoAsk(false);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        LS.set("geo", "ja");
        const m = mapRef.current;
        if (!m || ref.current.display.points.length > 0) return;
        m.jumpTo({ center: [p.coords.longitude, p.coords.latitude], zoom: Math.max(m.getZoom(), 13) });
      },
      (e) => {
        if (e.code === e.PERMISSION_DENIED) LS.set("geo", "nee");
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  }, []);
  useEffect(() => {
    if (!mapReady || initial.state?.points.length || !("geolocation" in navigator)) return;
    let cancelled = false;
    const ask = () => !cancelled && LS.get("geo") !== "nee" && setGeoAsk(true);
    if (!navigator.permissions) return void ask();
    navigator.permissions
      .query({ name: "geolocation" })
      .then((s) => {
        if (cancelled) return;
        if (s.state === "granted") locate();
        else if (s.state === "prompt") ask();
      })
      .catch(ask);
    return () => {
      cancelled = true;
    };
  }, [mapReady, initial.state, locate]);

  // ---------- Stukken berekenen ----------
  useEffect(() => {
    const f = () => setTick((t) => t + 1);
    cacheListeners.add(f);
    return () => {
      cacheListeners.delete(f);
    };
  }, []);
  const failed = useRef(new Set<string>());
  useEffect(() => {
    const missing = display.legs
      .map((l, i) => (l ? null : i))
      .filter((i): i is number => i != null && display.modes[i] === "route");
    for (const i of missing) {
      const a = display.points[i];
      const b = display.points[i + 1];
      const k = legKey(a, b, "route", profile);
      if (failed.current.has(k)) continue;
      failed.current.add(k); // niet dubbel starten; weg bij succes
      setInFlight((x) => x + 1);
      cache
        .get(a, b, "route", profile)
        .then(() => failed.current.delete(k))
        .catch((e) => {
          if (e instanceof NoRouteError) {
            // Geen weg: rechte lijn, zodat je verder kunt (net als handmatig).
            cache.put(a, b, "route", profile, { ...straightLeg(a, b), mode: "route" });
            failed.current.delete(k);
            setNotice(`${e.message} Daar is een rechte lijn getekend.`);
          } else {
            setError(e instanceof Error && e.name !== "AbortError" && e.name !== "TimeoutError" ? e.message : "De router reageert niet. Probeer het opnieuw.");
          }
        })
        .finally(() => {
          setInFlight((x) => x - 1);
          setTick((t) => t + 1);
        });
    }
  }, [display, profile, cache]);

  const retry = () => {
    failed.current.clear();
    setError(null);
    setTick((t) => t + 1);
  };

  // ---------- Toetsenbord en waarschuwing bij weggaan ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        setHist((h) => (e.shiftKey ? redo(h) : undo(h)));
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        setHist(redo);
      } else if (e.key === "Escape") {
        setMenu(null);
        setSelected(null);
        setSearch(null);
      } else if ((e.key === "Delete" || e.key === "Backspace") && selected != null) {
        update((s) => removePoint(s, selected));
        setSelected(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, update]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // ---------- Acties ----------
  const newMode: LegMode = manual ? "straight" : "route";
  const n = present.points.length;

  const generate = async () => {
    const m = mapRef.current;
    const c = m?.getCenter();
    const start: LngLat = present.points[0] ?? (c ? [c.lng, c.lat] : DEFAULT_CENTER);
    if (!(loopKm >= 1 && loopKm <= 300)) return setError("Kies een afstand tussen 1 en 300 km.");
    setError(null);
    setInFlight((x) => x + 1);
    try {
      const s = await generateLoop(start, loopKm * 1000, profile, Math.random() * 360, cache);
      // Berekende stukken staan in de cache; in de toestand alleen de punten.
      update(() => ({ ...s, legs: s.legs.map(() => null) }));
      setOrigin("generated");
      if (m) m.fitBounds(bounds(s.legs.flatMap((l) => l?.coords ?? [])), { padding: 60 });
    } catch (e) {
      setError(e instanceof NoRouteError ? "Geen rondje gevonden vanaf dit punt. Kies een startpunt op of bij een weg." : e instanceof Error ? e.message : String(e));
    } finally {
      setInFlight((x) => x - 1);
    }
  };

  const importGpx = async (file: File) => {
    const g = parseGpx(await file.text());
    if (g.coords.length < 2) return setError("Geen route gevonden in dit GPX-bestand.");
    const s = simplify(g.coords, g.ele, 2);
    update(() => splitTrack(s.coords, s.ele));
    if (!name && g.name) setName(g.name);
    setOrigin("gpx");
    mapRef.current?.fitBounds(bounds(s.coords), { padding: 60 });
  };

  const defaultName = () =>
    `${origin === "generated" ? "Rondje" : "Route"} ${PLAN_PROFILES[profile].label.toLowerCase()}${merged ? ` ${Math.round(merged.distance_m / 1000)} km` : ""}`;

  const save = async () => {
    if (!merged) return;
    if (!merged.complete) return setError("Wacht tot de route helemaal berekend is.");
    setSaving(true);
    setError(null);
    try {
      const id = await saveEditorRoute(createClient(), {
        id: initial.id,
        name: name.trim() || defaultName(),
        profile,
        source: origin,
        route: merged,
        data: toSaved(display, merged, profile),
        workoutId: initial.workoutId,
      });
      setDirty(false);
      router.push(initial.forActivity ? `/activiteit/nieuw?route=${id}` : `/routes/${id}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };

  const downloadGpx = () => {
    if (!merged) return;
    const title = name.trim() || defaultName();
    const blob = new Blob([toGpx(title, merged.coords, merged.ele)], { type: "application/gpx+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = gpxFilename(title);
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const runSearch = async (q: string, target: number | null) => {
    if (!q.trim()) return;
    setSearch({ q, results: [], target, busy: true });
    try {
      const c = mapRef.current?.getCenter();
      const results = await geocode(q, c ? [c.lng, c.lat] : undefined);
      setSearch({ q, results, target, busy: false });
    } catch {
      setSearch({ q, results: [], target, busy: false });
      setError("Zoeken mislukt.");
    }
  };

  const pickResult = (r: SearchResult) => {
    const t = search?.target;
    if (t != null) update((s) => movePoint(s, t, r.p));
    else if (!n) update((s) => addPoint(s, r.p, newMode));
    mapRef.current?.flyTo({ center: r.p, zoom: Math.max(mapRef.current.getZoom(), 14) });
    setSearch(null);
  };

  // ---------- Afgeleide cijfers ----------
  const stats = useMemo(() => {
    if (!merged) return null;
    const known = merged.ele.filter((e): e is number => e != null);
    return {
      distance: merged.distance_m,
      gain: merged.elevation_gain_m,
      loss: merged.elevation_loss_m,
      time: estimateSeconds(profile, merged.distance_m, merged.elevation_gain_m),
      maxGrad: maxGradient(merged),
      high: known.length ? Math.max(...known) : null,
      low: known.length ? Math.min(...known) : null,
      surface: breakdown<Surface>(merged, "surface"),
      way: breakdown<WayType>(merged, "way"),
    };
  }, [merged, profile]);

  const busy = inFlight > 0;
  const menuState = menu && menu.i < n ? menu : null;

  // ---------- Weergave ----------
  const toolbar: { icon: IconName; label: string; onClick: () => void; disabled?: boolean; active?: boolean }[] = [
    { icon: "undo", label: "Ongedaan maken (Ctrl+Z)", onClick: () => setHist(undo), disabled: !hist.past.length },
    { icon: "redo", label: "Opnieuw (Ctrl+Shift+Z)", onClick: () => setHist(redo), disabled: !hist.future.length },
    { icon: "loop", label: "Terug naar start", onClick: () => update((s) => backToStart(s, newMode)), disabled: n < 2 },
    { icon: "outback", label: "Heen en terug", onClick: () => update(outAndBack), disabled: n < 2 },
    { icon: "reverse", label: "Richting omdraaien", onClick: () => update(reverseRoute), disabled: n < 2 },
    { icon: "manual", label: manual ? "Handmatig aan: rechte lijnen" : "Handmatig (rechte lijnen, bijv. door een veld)", onClick: () => setManual((x) => !x), active: manual },
    { icon: "trash", label: "Route wissen", onClick: () => update(() => ({ points: [], modes: [], legs: [] })), disabled: !n },
  ];

  const statTiles = stats && (
    <dl className="grid grid-cols-3 gap-x-3 gap-y-2">
      <Stat label="Afstand" value={fmtDist(stats.distance)} big />
      <Stat label="Hoogtemeters" value={`${stats.gain} m`} big />
      <Stat label="Geschatte tijd" value={duration(stats.time)} big />
      <Stat label="Dalen" value={`${stats.loss} m`} />
      <Stat label="Steilste stuk" value={stats.maxGrad != null ? `${stats.maxGrad.toLocaleString("nl-NL", { maximumFractionDigits: 1 })}%` : "–"} />
      <Stat label="Hoogste punt" value={stats.high != null ? `${Math.round(stats.high)} m` : "–"} />
    </dl>
  );

  const panel = (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setDirty(true);
          }}
          placeholder={defaultName()}
          className="input text-base font-semibold placeholder:font-normal"
          aria-label="Naam van de route"
        />
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Sport">
          {(Object.keys(PLAN_PROFILES) as PlanProfile[]).map((p) => (
            <button
              key={p}
              role="radio"
              aria-checked={profile === p}
              onClick={() => {
                setProfile(p);
                setDirty(true);
              }}
              className={`rounded-full border px-3 py-1 text-sm ${profile === p ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-400"}`}
            >
              {PLAN_PROFILES[p].label}
            </button>
          ))}
        </div>
      </div>

      {statTiles ?? (
        <div className="rounded-xl border border-dashed border-zinc-300 p-4 text-sm text-zinc-600">
          <p className="font-medium text-zinc-800">Zo maak je een route</p>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>Klik of tik op de kaart om punten te zetten; de route volgt de wegen.</li>
            <li>Sleep een punt om het te verplaatsen, of pak de lijn vast om een punt in te voegen.</li>
            <li>Klik op een punt voor meer opties (verwijderen, eindig hier, handmatig).</li>
            <li>Of laat een rondje maken van een gekozen afstand.</li>
          </ul>
        </div>
      )}

      <section className="card">
        <button onClick={() => setLoopOpen((x) => !x)} className="flex w-full items-center justify-between px-3 py-2.5 text-sm font-medium">
          <span className="flex items-center gap-2">
            <Icon name="dice" className="h-4 w-4" /> Rondje maken van een afstand
          </span>
          <Icon name={loopOpen ? "chevronUp" : "chevronDown"} className="h-4 w-4 text-zinc-500" />
        </button>
        {loopOpen && (
          <div className="flex flex-col gap-2 border-t border-zinc-100 px-3 py-3 text-sm">
            <p className="text-zinc-600">
              {n ? "Start bij je eerste punt." : "Start in het midden van de kaart (of zet eerst een startpunt)."}
            </p>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={300}
                value={loopKm}
                onChange={(e) => setLoopKm(Number(e.target.value))}
                className="input w-24"
                aria-label="Afstand in km"
              />
              <span>km</span>
              <button onClick={generate} disabled={busy} className="btn btn-primary btn-sm ml-auto">
                {origin === "generated" && n ? "Ander rondje" : "Maak rondje"}
              </button>
            </div>
            {n > 1 && <p className="text-xs text-zinc-500">Dit vervangt je huidige route (Ctrl+Z zet hem terug).</p>}
          </div>
        )}
      </section>

      {stats && stats.surface.length > 0 && (
        <section className="flex flex-col gap-3">
          <Breakdown title="Ondergrond" items={stats.surface} meta={SURFACES} />
          <Breakdown title="Wegtype" items={stats.way} meta={WAYTYPES} />
        </section>
      )}

      {merged && (
        <section className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Lijnkleur op de kaart</span>
          <div className="grid grid-cols-4 overflow-hidden rounded-lg border border-zinc-300 text-xs">
            {(
              [
                ["plain", "Route"],
                ["helling", "Helling"],
                ["ondergrond", "Ondergrond"],
                ["wegtype", "Wegtype"],
              ] as const
            ).map(([k, l]) => (
              <button key={k} onClick={() => setColorBy(k)} className={`px-1 py-1.5 ${colorBy === k ? "bg-zinc-900 text-white" : "bg-white hover:bg-zinc-50"}`}>
                {l}
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-wrap gap-2 text-sm">
        <label className="btn btn-secondary btn-sm cursor-pointer">
          <Icon name="upload" className="h-4 w-4" /> GPX importeren
          <input
            type="file"
            accept=".gpx,application/gpx+xml"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importGpx(f);
              e.target.value = "";
            }}
          />
        </label>
        <button onClick={downloadGpx} disabled={!merged} className="btn btn-secondary btn-sm">
          <Icon name="download" className="h-4 w-4" /> GPX downloaden
        </button>
        {initial.id && (
          <Link href={`/routes/${initial.id}`} className="btn btn-ghost btn-sm">
            Annuleren
          </Link>
        )}
      </div>
      <p className="text-xs text-zinc-400">
        Routes over OpenStreetMap, berekend met BRouter. Tip: Ctrl+Z / Ctrl+Shift+Z, Delete verwijdert een gekozen punt.
      </p>
    </div>
  );

  const saveButton = (
    <button
      onClick={save}
      disabled={!merged || saving || busy}
      className="btn btn-primary"
    >
      {saving ? "Opslaan…" : initial.id ? "Wijzigingen opslaan" : initial.forActivity ? "Route gebruiken" : "Route opslaan"}
    </button>
  );

  return (
    <div
      className="rondje-fullbleed flex w-full overflow-hidden bg-zinc-100"
    >
      {/* Zijpaneel (desktop) */}
      <aside className="hidden w-[340px] shrink-0 flex-col border-r border-zinc-200 bg-zinc-50 md:flex">
        <div className="flex-1 overflow-y-auto p-4">{panel}</div>
        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-white p-3">{saveButton}</div>
      </aside>

      {/* Kaart */}
      {/* Op mobiel de kaartknoppen boven het onderblad houden */}
      <div className="relative min-w-0 flex-1 [&_.maplibregl-ctrl-bottom-right]:mb-[84px] md:[&_.maplibregl-ctrl-bottom-right]:mb-0">
        <div className="absolute inset-0">
          {/* maplibre zet zelf position: relative op dit element, daarom een extra laag */}
          <div ref={mapEl} className="h-full w-full" />
        </div>

        {/* Werkbalk */}
        <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start gap-1.5 md:gap-2">
          <div className="pointer-events-auto flex max-w-full overflow-x-auto rounded-xl bg-white p-1 shadow-md">
            {toolbar.map((b) => (
              <button
                key={b.icon}
                onClick={b.onClick}
                disabled={b.disabled}
                title={b.label}
                aria-label={b.label}
                aria-pressed={b.active}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg disabled:opacity-30 md:h-10 md:w-10 ${b.active ? "bg-brand-100 text-brand-700" : "text-zinc-700 hover:bg-zinc-100"}`}
              >
                <Icon name={b.icon} />
              </button>
            ))}
          </div>
          <div className="pointer-events-auto ml-auto flex gap-1.5 md:gap-2">
            <button
              onClick={() => setSearch(search ? null : { q: "", results: [], target: null, busy: false })}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-zinc-700 shadow-md hover:bg-zinc-50 md:h-12 md:w-12"
              title="Plaats zoeken"
              aria-label="Plaats zoeken"
            >
              <Icon name="search" />
            </button>
            <button
              onClick={() => setLayersOpen((x) => !x)}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-zinc-700 shadow-md hover:bg-zinc-50 md:h-12 md:w-12"
              title="Kaartstijl"
              aria-label="Kaartstijl"
            >
              <Icon name="layers" />
            </button>
          </div>
        </div>

        {manual && (
          <div className="pointer-events-none absolute left-1/2 top-16 -translate-x-1/2 rounded-full bg-brand-400 px-3 py-1 text-xs font-medium text-zinc-900 shadow">
            Handmatig: nieuwe stukken worden rechte lijnen
          </div>
        )}

        {/* Zoeken */}
        {search && (
          <div className="absolute right-2 top-16 z-20 w-[min(22rem,calc(100%-1rem))] rounded-xl bg-white p-2 shadow-lg">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runSearch(search.q, search.target);
              }}
              className="flex gap-2"
            >
              <input
                autoFocus
                value={search.q}
                onChange={(e) => setSearch({ ...search, q: e.target.value })}
                placeholder={search.target != null ? `Nieuwe plek voor ${search.target === 0 ? "start" : `punt ${search.target}`}` : "Zoek een plaats of adres"}
                className="input min-w-0 flex-1"
              />
              <button className="btn btn-primary btn-sm">Zoek</button>
            </form>
            {search.busy && <p className="px-2 pt-2 text-sm text-zinc-500">Zoeken…</p>}
            <ul className="mt-1 max-h-72 overflow-y-auto">
              {search.results.map((r, i) => (
                <li key={i}>
                  <button onClick={() => pickResult(r)} className="w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-zinc-100">
                    <span className="font-medium">{r.name}</span>
                    {r.sub && <span className="block text-xs text-zinc-500">{r.sub}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Kaartstijl */}
        {layersOpen && (
          <div className="absolute right-2 top-16 z-20 w-64 rounded-xl bg-white p-3 text-sm shadow-lg">
            <p className="mb-1.5 font-medium">Kaart</p>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(BASEMAPS) as Basemap[]).map((b) => (
                <button key={b} onClick={() => setBasemap(b)} className={`rounded-lg border px-2 py-1.5 text-left ${basemap === b ? "border-brand-500 bg-brand-50 text-brand-800" : "border-zinc-200 hover:bg-zinc-50"}`}>
                  {BASEMAPS[b].label}
                </button>
              ))}
            </div>
            <p className="mb-1.5 mt-3 font-medium">Extra laag</p>
            {(Object.keys(OVERLAYS) as Overlay[]).map((o) => (
              <label key={o} className="flex items-center gap-2 py-1">
                <input type="checkbox" checked={overlay === o} onChange={(e) => setOverlay(e.target.checked ? o : null)} className="accent-brand-600" />
                {OVERLAYS[o].label}
              </label>
            ))}
          </div>
        )}

        {/* Menu bij een punt */}
        {menuState && (
          <WaypointMenu
            i={menuState.i}
            n={n}
            x={menuState.x}
            y={menuState.y}
            manualLeg={menuState.i > 0 && present.modes[menuState.i - 1] === "straight"}
            onClose={() => {
              setMenu(null);
              setSelected(null);
            }}
            onToggleManual={() => update((s) => setLegMode(s, menuState.i - 1, s.modes[menuState.i - 1] === "straight" ? "route" : "straight"))}
            onCustomize={() => {
              setSearch({ q: "", results: [], target: menuState.i, busy: false });
              setMenu(null);
            }}
            onEndHere={() => update((s) => endAt(s, menuState.i))}
            onStartHere={() => update((s) => startAt(s, menuState.i))}
            onDelete={() => {
              update((s) => removePoint(s, menuState.i));
              setSelected(null);
            }}
          />
        )}

        {/* Meldingen */}
        <div className="pointer-events-none absolute inset-x-2 top-16 flex flex-col items-center gap-2 md:top-16">
          {busy && <div className="rounded-full bg-white px-3 py-1 text-xs font-medium text-zinc-700 shadow">Route berekenen…</div>}
          {error && (
            <div className="pointer-events-auto flex max-w-md items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 shadow">
              <span>{error}</span>
              <button onClick={retry} className="font-medium underline">
                Opnieuw
              </button>
              <button onClick={() => setError(null)} aria-label="Sluiten">
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>
          )}
          {geoAsk && (
            <div className="pointer-events-auto flex max-w-md flex-wrap items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm text-zinc-800 shadow">
              <span>Mag Rondje je locatie gebruiken als startpunt van de kaart?</span>
              <span className="flex gap-1.5">
                <button onClick={locate} className="btn btn-primary btn-sm">
                  Ja
                </button>
                <button
                  onClick={() => {
                    LS.set("geo", "nee");
                    setGeoAsk(false);
                  }}
                  className="btn btn-ghost btn-sm"
                >
                  Nee
                </button>
              </span>
            </div>
          )}
          {notice && (
            <div className="pointer-events-auto flex max-w-md items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 shadow">
              <span>{notice}</span>
              <button onClick={() => setNotice(null)} aria-label="Sluiten">
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Hoogteprofiel (desktop) */}
        {merged && (
          <div className="absolute bottom-3 left-3 right-14 hidden h-40 rounded-xl bg-white/95 p-3 shadow-md backdrop-blur md:block">
            <ElevationProfile dist={merged.dist} ele={merged.ele} hoverD={hoverD} onHover={setHoverD} className="h-full" />
          </div>
        )}

        {/* Onderblad (mobiel) */}
        <div className="absolute inset-x-0 bottom-0 z-10 rounded-t-2xl bg-white shadow-[0_-4px_16px_rgba(0,0,0,.12)] md:hidden">
          <button onClick={() => setSheetOpen((x) => !x)} className="flex w-full justify-center pt-2 pb-1" aria-label={sheetOpen ? "Inklappen" : "Uitklappen"}>
            <span className="h-1.5 w-10 rounded-full bg-zinc-300" />
          </button>
          <div className="flex items-center gap-3 px-4 pb-3">
            <button onClick={() => setSheetOpen((x) => !x)} className="min-w-0 flex-1 text-left">
              {stats ? (
                <span className="flex gap-4 text-sm">
                  <span>
                    <b className="text-base">{fmtDist(stats.distance)}</b>
                  </span>
                  <span className="text-zinc-600">↑ {stats.gain} m</span>
                  <span className="text-zinc-600">{duration(stats.time)}</span>
                </span>
              ) : (
                <span className="text-sm text-zinc-600">Tik op de kaart om te beginnen</span>
              )}
            </button>
            {saveButton}
          </div>
          {sheetOpen && (
            <div className="max-h-[55dvh] overflow-y-auto border-t border-zinc-100 px-4 py-3">
              {merged && (
                <ElevationProfile dist={merged.dist} ele={merged.ele} hoverD={hoverD} onHover={setHoverD} className="mb-4 h-32" />
              )}
              {panel}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- Kleine onderdelen ----------

function WaypointMenu(props: {
  i: number;
  n: number;
  x: number;
  y: number;
  manualLeg: boolean;
  onClose: () => void;
  onToggleManual: () => void;
  onCustomize: () => void;
  onEndHere: () => void;
  onStartHere: () => void;
  onDelete: () => void;
}) {
  const { i, n } = props;
  const title = i === 0 ? "Start" : i === n - 1 ? "Finish" : `Punt ${i}`;
  const item = "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-zinc-100";
  return (
    <div
      className="absolute z-30 w-56 rounded-xl bg-white p-1.5 shadow-xl ring-1 ring-black/5"
      style={{ left: `min(${props.x + 16}px, calc(100% - 14.5rem))`, top: `min(${Math.max(8, props.y - 20)}px, calc(100% - 16rem))` }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between px-2.5 pt-1 pb-1.5">
        <span className="font-semibold">{title}</span>
        <button onClick={props.onClose} aria-label="Sluiten" className="text-zinc-500 hover:text-zinc-800">
          <Icon name="close" className="h-4 w-4" />
        </button>
      </div>
      {i > 0 && (
        <label className={`${item} cursor-pointer`}>
          <input type="checkbox" checked={props.manualLeg} onChange={props.onToggleManual} className="h-4 w-4 accent-brand-600" />
          Handmatig stuk hierheen
        </label>
      )}
      <button className={item} onClick={props.onCustomize}>
        <Icon name="pencil" className="h-4 w-4" /> Aanpassen (adres zoeken)
      </button>
      {i < n - 1 && (
        <button className={item} onClick={props.onEndHere}>
          <Icon name="flag" className="h-4 w-4" /> Eindig hier
        </button>
      )}
      {i > 0 && (
        <button className={item} onClick={props.onStartHere}>
          <Icon name="start" className="h-4 w-4" /> Begin hier
        </button>
      )}
      <button className={`${item} text-red-600`} onClick={props.onDelete}>
        <Icon name="trash" className="h-4 w-4" /> Verwijderen
      </button>
    </div>
  );
}

function Stat({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div>
      <dt className="text-[11px] text-zinc-500">{label}</dt>
      <dd className={big ? "text-lg font-semibold tabular-nums" : "text-sm font-medium tabular-nums"}>{value}</dd>
    </div>
  );
}

function Breakdown<K extends string>({
  title,
  items,
  meta,
}: {
  title: string;
  items: { key: K; m: number; pct: number }[];
  meta: Record<K, { label: string; color: string }>;
}) {
  return (
    <div className="text-sm">
      <p className="mb-1.5 font-medium">{title}</p>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-zinc-100">
        {items.map((x) => (
          <span key={x.key} style={{ width: `${x.pct}%`, background: meta[x.key].color }} title={meta[x.key].label} />
        ))}
      </div>
      <ul className="mt-2 space-y-1 text-xs text-zinc-600">
        {items.map((x) => (
          <li key={x.key} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: meta[x.key].color }} />
            <span className="truncate">{meta[x.key].label}</span>
            <span className="ml-auto tabular-nums">{fmtDist(x.m)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- Hulpjes ----------

interface LineDrag {
  leg: number;
  x: number;
  y: number;
  moved: boolean;
  last?: LngLat;
}

interface SearchResult {
  name: string;
  sub: string;
  p: LngLat;
}

/** Plaatsen zoeken via Photon (gratis geocoder van Komoot op OSM-data). */
async function geocode(q: string, near?: LngLat): Promise<SearchResult[]> {
  const u = new URL("https://photon.komoot.io/api/");
  u.searchParams.set("q", q);
  u.searchParams.set("limit", "6");
  if (near) {
    u.searchParams.set("lon", String(near[0]));
    u.searchParams.set("lat", String(near[1]));
  }
  const res = await fetch(u, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(String(res.status));
  const json = (await res.json()) as {
    features: { geometry: { coordinates: [number, number] }; properties: Record<string, string | undefined> }[];
  };
  return json.features.map((f) => {
    const p = f.properties;
    const street = [p.street, p.housenumber].filter(Boolean).join(" ");
    return {
      name: p.name ?? street ?? p.city ?? "Onbekend",
      sub: [p.name ? street : null, p.city, p.state, p.country].filter(Boolean).join(", "),
      p: f.geometry.coordinates,
    };
  });
}

function fmtDist(m: number) {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toLocaleString("nl-NL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
}

function setGeo(m: maplibregl.Map, id: string, data: GeoJSON.GeoJSON) {
  (m.getSource(id) as maplibregl.GeoJSONSource | undefined)?.setData(data);
}

const point = (p: LngLat): GeoJSON.Feature => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: p } });
const line = (c: LngLat[]): GeoJSON.Feature => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: c } });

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

/** Route in stukken met dezelfde kleur (helling, ondergrond of wegtype). */
function coloredSegments(r: MergedRoute, by: Exclude<ColorBy, "plain">): GeoJSON.FeatureCollection {
  const grad = by === "helling" ? gradients(r.dist, r.ele, 100) : null;
  const colorAt = (j: number) =>
    by === "helling" ? gradientColor(grad![j]) : by === "ondergrond" ? SURFACES[r.surface[j]].color : WAYTYPES[r.way[j]].color;
  const features: GeoJSON.Feature[] = [];
  let start = 0;
  let color = r.coords.length > 1 ? colorAt(1) : "";
  for (let j = 2; j <= r.coords.length; j++) {
    const c = j < r.coords.length ? colorAt(j) : null;
    if (c !== color) {
      features.push({ type: "Feature", properties: { color }, geometry: { type: "LineString", coordinates: r.coords.slice(start, j) } });
      start = j - 1;
      color = c ?? "";
    }
  }
  return { type: "FeatureCollection", features };
}
