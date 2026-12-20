"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { List, MapPin } from "lucide-react";
import type { Sport } from "@/lib/connectors/types";
import { createClient } from "@/lib/supabase/client";
import { mapActivities } from "@/lib/insights-api";
import { clusterPlaces, coordLabel, distanceM, farthestFromHome, type MapActivity, type Place } from "@/lib/places";
import { filterHref } from "@/lib/activity-filter";
import { SPORT_LABEL, km, monthYear, type Units } from "@/lib/format";
import { SportIcon } from "@/components/ui/SportIcon";
import { EmptyState, Loading } from "@/components/ui/PageHeader";
import { PlacesMap } from "./PlacesMap";

const SPORTS: Sport[] = ["ride", "run", "walk", "hike", "swim", "other"];
const SHOW = 12;

/**
 * Plekken: kaart met al je routes en een lijst van de plekken waar je start.
 * Haalt de lijnen zelf op in de browser, zodat de pagina snel verschijnt.
 */
export function PlacesView({ units }: { units: Units }) {
  const [acts, setActs] = useState<MapActivity[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sport, setSport] = useState<Sport | null>(null);
  const [selected, setSelected] = useState<Place | null>(null);
  const [all, setAll] = useState(false);

  useEffect(() => {
    mapActivities(createClient())
      .then(setActs)
      .catch((e: { message?: string }) => setError(e?.message ?? "Onbekende fout"));
  }, []);

  const shown = useMemo(() => (acts ?? []).filter((a) => !sport || a.sport === sport), [acts, sport]);
  const places = useMemo(() => clusterPlaces(shown), [shown]);
  const names = usePlaceNames(places);
  const sports = SPORTS.filter((s) => acts?.some((a) => a.sport === s));

  if (error) {
    return <p className="card p-4 text-sm text-red-700">Kon je routes niet laden: {error}</p>;
  }
  if (!acts) return <Loading />;
  if (!acts.length) {
    return (
      <EmptyState icon={<MapPin className="size-10" />} title="Nog geen plekken">
        Zodra er activiteiten met GPS binnenkomen, zie je hier waar je geweest bent.
      </EmptyState>
    );
  }

  const nameOf = (p: Place) => p.name ?? names[key(p)] ?? cachedName(p) ?? coordLabel(p.lng, p.lat);
  const home = places[0];
  const far = farthestFromHome(places);
  const visible = all ? places : places.slice(0, SHOW);

  return (
    <div className="flex flex-col gap-5">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Plekken" value={places.length.toLocaleString("nl-NL")} note="waar je minstens één keer startte" />
        <Tile label="Thuisbasis" value={home ? nameOf(home) : "–"} note={home ? `${home.activities} keer gestart` : undefined} small />
        <Tile
          label="Verste plek"
          value={far ? nameOf(far.place) : "–"}
          note={far ? `${km(far.distance_m, units).replace(/,\d+ /, " ")} van huis` : undefined}
          small
        />
        <Tile label="Met GPS" value={shown.length.toLocaleString("nl-NL")} note={sport ? SPORT_LABEL[sport].toLowerCase() : "activiteiten op de kaart"} />
      </section>

      {sports.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Sport">
          <button type="button" className={chip(!sport)} aria-pressed={!sport} onClick={() => (setSport(null), setSelected(null))}>
            Alles
          </button>
          {sports.map((s) => (
            <button
              key={s}
              type="button"
              className={chip(sport === s)}
              aria-pressed={sport === s}
              onClick={() => (setSport(sport === s ? null : s), setSelected(null))}
            >
              <SportIcon sport={s} size="xs" /> {SPORT_LABEL[s]}
            </button>
          ))}
        </div>
      )}

      <section className="card overflow-hidden p-0">
        <PlacesMap acts={shown} places={places} selected={selected} onSelect={setSelected} />
        <p className="px-4 py-2 text-xs text-zinc-500">
          Al je routes over elkaar: hoe donkerder, hoe vaker je er was. Klik op een lijn voor de activiteit, op een bolletje
          voor de plek.
        </p>
      </section>

      <section className="card p-4 md:p-5">
        <h2 className="section-title mb-3">Je plekken</h2>
        <ul className="divide-y divide-zinc-100">
          {visible.map((p) => {
            const active = selected === p;
            return (
              <li key={key(p)} className={`-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 ${active ? "bg-brand-50/70" : ""}`}>
                <button type="button" onClick={() => setSelected(p)} className="flex min-w-0 flex-1 items-center gap-3 text-left" title="Toon op de kaart">
                  <MapPin className={`size-4 shrink-0 ${active ? "text-brand-600" : "text-zinc-400"}`} aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{nameOf(p)}</span>
                    <span className="block text-xs text-zinc-500">
                      {p.activities}× · {km(p.distance_m, units).replace(/,\d+ /, " ")} ·{" "}
                      {monthYear(p.first) === monthYear(p.last) ? monthYear(p.last) : `${monthYear(p.first)} – ${monthYear(p.last)}`}
                      {home && p !== home ? ` · ${km(distanceM(home.lng, home.lat, p.lng, p.lat), units).replace(/,\d+ /, " ")} van huis` : ""}
                    </span>
                  </span>
                </button>
                <span className="hidden shrink-0 gap-1 sm:flex">
                  {p.sports.slice(0, 3).map((s) => (
                    <SportIcon key={s} sport={s} size="xs" />
                  ))}
                </span>
                <Link
                  href={filterHref({
                    labels: [],
                    sport: sport ?? undefined,
                    near: { lng: p.lng, lat: p.lat, km: p.radius_m / 1000 },
                    place: nameOf(p),
                  })}
                  className="btn btn-ghost btn-sm shrink-0"
                  title={`Activiteiten die bij ${nameOf(p)} starten`}
                >
                  <List className="size-4" aria-hidden="true" /> <span className="hidden sm:inline">Activiteiten</span>
                </Link>
              </li>
            );
          })}
        </ul>
        {places.length > SHOW && (
          <button type="button" className="btn btn-secondary btn-sm mt-3" onClick={() => setAll(!all)}>
            {all ? "Minder tonen" : `Alle ${places.length} plekken`}
          </button>
        )}
      </section>
    </div>
  );
}

const key = (p: Place) => `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;

/** Eerder opgezochte naam uit de browser. Alleen in de browser aanroepen (na het laden van de routes). */
function cachedName(p: Place): string | null {
  try {
    return localStorage.getItem(`rondje:plek:${key(p)}`);
  } catch {
    return null;
  }
}

/**
 * Namen voor plekken zonder plaatsnaam in de activiteitnamen (bijvoorbeeld "Afternoon Ride" uit Strava):
 * opzoeken bij OpenStreetMap (Nominatim), één per seconde zoals hun gebruiksregels vragen, en bewaren in de browser.
 */
function usePlaceNames(places: Place[]): Record<string, string> {
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    let stop = false;
    const todo = places.filter((p) => !p.name && !cachedName(p)).slice(0, 15);
    (async () => {
      for (const p of todo) {
        if (stop) return;
        try {
          const r = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=12&accept-language=nl&lat=${p.lat.toFixed(4)}&lon=${p.lng.toFixed(4)}`,
          );
          if (!r.ok) return;
          const j = (await r.json()) as { address?: Record<string, string>; name?: string };
          const a = j.address ?? {};
          const name = a.village ?? a.town ?? a.city ?? a.municipality ?? a.suburb ?? j.name;
          if (name && !stop) {
            localStorage.setItem(`rondje:plek:${key(p)}`, name);
            setNames((n) => ({ ...n, [key(p)]: name }));
          }
        } catch {
          return; // geen netwerk: dan blijven de coördinaten staan
        }
        await new Promise((res) => setTimeout(res, 1100));
      }
    })();
    return () => {
      stop = true;
    };
  }, [places]);
  return names;
}

function chip(active: boolean) {
  return `inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium whitespace-nowrap ring-1 transition ring-inset ${
    active ? "bg-zinc-900 text-white ring-zinc-900" : "bg-white text-zinc-700 ring-zinc-200 hover:bg-zinc-50"
  }`;
}

function Tile({ label, value, note, small }: { label: string; value: string; note?: string; small?: boolean }) {
  return (
    <div className="card min-w-0 p-4">
      <h2 className="stat-label">{label}</h2>
      <div className={`mt-1 truncate ${small ? "text-lg font-bold" : "stat-value"}`} title={value}>
        {value}
      </div>
      {note && <p className="text-xs text-zinc-500">{note}</p>}
    </div>
  );
}
