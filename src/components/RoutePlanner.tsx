"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { savePlannedRoute } from "@/lib/planner-api";
import { PLAN_PROFILES, gpxFilename, toGpx, type LngLat, type PlanProfile, type PlannedRoute } from "@/lib/routing";
import { duration, km } from "@/lib/format";
import { LineChart } from "./LineChart";

// Zelfde worker als RouteMap: zonder deze regel tekent MapLibre geen lijnen.
maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

type Mode = "points" | "loop";
const DEFAULT_CENTER: LngLat = [5.387, 52.156]; // Amersfoort
const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

/** Geschatte tijd, puur ter indicatie. */
function estimate(profile: PlanProfile, m: number, gain: number): number {
  const kmh = { run: 10, road: 27, trekking: 18, gravel: 20, mtb: 15 }[profile];
  const climbPenalty = profile === "run" ? 6 : 3; // seconden per hoogtemeter
  return (m / 1000 / kmh) * 3600 + gain * climbPenalty;
}

export interface PlannerPreset {
  /** Afstand voor een rondje; zet de planner meteen in "Rondje van X km". */
  km?: number;
  profile?: PlanProfile;
  /** Geplande training waaraan een opgeslagen route gekoppeld wordt. */
  workoutId?: string;
}

export function RoutePlanner({ preset = {} }: { preset?: PlannerPreset }) {
  const mapEl = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);
  const [mode, setMode] = useState<Mode>(preset.km ? "loop" : "points");
  const [profile, setProfile] = useState<PlanProfile>(preset.profile ?? "run");
  const [points, setPoints] = useState<LngLat[]>([]);
  const [loopKm, setLoopKm] = useState(preset.km ?? 10);
  const [computed, setRoute] = useState<PlannedRoute | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const modeRef = useRef(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  const router = useRouter();
  // In punten-modus is er pas een route vanaf twee punten.
  const route = mode === "points" && points.length < 2 ? null : computed;

  // Kaart één keer opzetten
  useEffect(() => {
    if (!mapEl.current) return;
    const m = new maplibregl.Map({
      container: mapEl.current,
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
      center: DEFAULT_CENTER,
      zoom: 12,
    });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }));
    m.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: false } }));
    m.on("load", () => {
      m.addSource("route", { type: "geojson", data: EMPTY });
      m.addLayer({
        id: "route-casing",
        type: "line",
        source: "route",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#ffffff", "line-width": 7 },
      });
      m.addLayer({
        id: "route",
        type: "line",
        source: "route",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#ea580c", "line-width": 4 },
      });
    });
    m.on("click", (e) => {
      const p: LngLat = [e.lngLat.lng, e.lngLat.lat];
      if (modeRef.current === "loop") setPoints([p]);
      else setPoints((prev) => (prev.length >= 50 ? prev : [...prev, p]));
      setSaved(null);
    });
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  // Route op de kaart tekenen
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const draw = () => {
      const src = m.getSource("route") as maplibregl.GeoJSONSource | undefined;
      src?.setData(
        route ? { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: route.coords } } : EMPTY,
      );
    };
    if (m.isStyleLoaded()) draw();
    else m.once("load", draw);
  }, [route]);

  // Markers voor de klikpunten (versleepbaar)
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    markers.current.forEach((mk) => mk.remove());
    markers.current = points.map((p, i) => {
      const color = i === 0 ? "#16a34a" : i === points.length - 1 && mode === "points" ? "#dc2626" : "#2563eb";
      const mk = new maplibregl.Marker({ color, draggable: true, scale: i === 0 || i === points.length - 1 ? 0.9 : 0.7 })
        .setLngLat(p)
        .addTo(m);
      mk.on("dragend", () => {
        const ll = mk.getLngLat();
        setPoints((prev) => prev.map((q, j) => (j === i ? [ll.lng, ll.lat] : q)));
        setSaved(null);
      });
      return mk;
    });
  }, [points, mode]);

  const compute = useCallback(async (body: object) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({ error: `Fout ${res.status}` }));
      if (!res.ok) throw new Error(json.error ?? `Fout ${res.status}`);
      setRoute(json as PlannedRoute);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, []);

  // Punten-modus: route opnieuw berekenen na elke wijziging
  useEffect(() => {
    if (mode !== "points" || points.length < 2) return;
    const t = setTimeout(() => compute({ profile, points }), 250);
    return () => clearTimeout(t);
  }, [mode, points, profile, compute]);

  const generateLoop = (direction?: number) => {
    if (!points[0]) return setError("Klik eerst op de kaart om een startpunt te kiezen.");
    setSaved(null);
    compute({ mode: "loop", profile, start: points[0], distance_km: loopKm, direction: direction ?? Math.random() * 360 });
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    setRoute(null);
    setError(null);
    setPoints((prev) => prev.slice(0, 1));
  };

  const downloadGpx = () => {
    if (!route) return;
    const title = name.trim() || defaultName();
    const blob = new Blob([toGpx(title, route.coords, route.elevation_m)], { type: "application/gpx+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = gpxFilename(title);
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const defaultName = () =>
    `${mode === "loop" ? "Rondje" : "Route"} ${PLAN_PROFILES[profile].label.toLowerCase()} ${route ? Math.round(route.distance_m / 1000) : ""} km`.trim();

  const save = async () => {
    if (!route) return;
    setBusy(true);
    setError(null);
    try {
      const id = await savePlannedRoute(
        createClient(),
        name.trim() || defaultName(),
        profile,
        mode === "loop" ? "generated" : "planner",
        route,
        preset.workoutId,
      );
      setSaved(id);
      router.refresh();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(/routes|relation|schema cache/i.test(msg) ? "Opslaan kan nog niet: de routes-tabel is er nog niet." : msg);
    } finally {
      setBusy(false);
    }
  };

  const btn = "rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm hover:bg-zinc-50 disabled:opacity-50";
  const primary = "rounded-md bg-orange-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-orange-700 disabled:opacity-50";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex overflow-hidden rounded-md border border-zinc-300 text-sm">
          {(["points", "loop"] as const).map((m) => (
            <button
              key={m}
              onClick={() => switchMode(m)}
              className={`px-3 py-1.5 ${mode === m ? "bg-zinc-900 text-white" : "bg-white hover:bg-zinc-50"}`}
            >
              {m === "points" ? "Punten klikken" : "Rondje van X km"}
            </button>
          ))}
        </div>
        <select
          value={profile}
          onChange={(e) => setProfile(e.target.value as PlanProfile)}
          className="rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm"
          aria-label="Soort route"
        >
          {Object.entries(PLAN_PROFILES).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
      </div>

      {mode === "points" ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-zinc-600">Klik op de kaart om punten toe te voegen; sleep een punt om het te verplaatsen.</span>
          <button className={btn} disabled={!points.length} onClick={() => setPoints((p) => p.slice(0, -1))}>
            Laatste punt weg
          </button>
          <button className={btn} disabled={points.length < 2} onClick={() => setPoints((p) => [...p, p[0]])}>
            Terug naar start
          </button>
          <button className={btn} disabled={!points.length} onClick={() => setPoints([])}>
            Opnieuw
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-zinc-600">{points[0] ? "Startpunt gekozen." : "Klik op de kaart voor je startpunt."}</span>
          <label className="flex items-center gap-1">
            <input
              type="number"
              min={1}
              max={300}
              value={loopKm}
              onChange={(e) => setLoopKm(Number(e.target.value))}
              className="w-20 rounded-md border border-zinc-300 px-2 py-1"
            />
            km
          </label>
          <button className={primary} disabled={!points[0] || busy} onClick={() => generateLoop()}>
            {route ? "Ander rondje" : "Maak rondje"}
          </button>
        </div>
      )}

      <div className="relative">
        <div ref={mapEl} className="h-[480px] w-full overflow-hidden rounded-lg border border-zinc-200" />
        {busy && (
          <div className="absolute left-3 top-3 rounded bg-white/90 px-2 py-1 text-sm shadow">Route berekenen…</div>
        )}
      </div>

      {error && <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {route && (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ["Afstand", km(route.distance_m)],
                ["Stijgen", `${route.elevation_gain_m} m`],
                ["Dalen", `${route.elevation_loss_m} m`],
                ["Geschatte tijd", duration(estimate(profile, route.distance_m, route.elevation_gain_m))],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="rounded-lg border border-zinc-200 bg-white p-3">
                <dt className="text-xs text-zinc-500">{k}</dt>
                <dd className="text-lg font-semibold">{v}</dd>
              </div>
            ))}
          </dl>

          <LineChart
            label="Hoogteprofiel"
            unit="m"
            x={route.distance_along_m.map((d) => d / 1000)}
            y={route.elevation_m}
            color="#0d9488"
          />

          <div className="flex flex-wrap items-center gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={defaultName()}
              className="min-w-60 flex-1 rounded-md border border-zinc-300 px-3 py-1.5 text-sm"
              aria-label="Naam van de route"
            />
            <button className={primary} onClick={save} disabled={busy}>
              Opslaan
            </button>
            <button className={btn} onClick={downloadGpx}>
              GPX downloaden
            </button>
          </div>
          {saved && (
            <p className="text-sm text-green-700">
              Route opgeslagen{preset.workoutId ? " en gekoppeld aan je training" : ""}.
            </p>
          )}
        </>
      )}
    </div>
  );
}
