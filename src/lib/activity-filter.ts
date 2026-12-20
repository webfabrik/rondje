// Filters en tijdlijn van de activiteitenlijst. Pure logica (geen React, geen Supabase), zodat de
// latere app dezelfde URL-parameters en filters kan gebruiken. De database-kant staat in
// search_activities / activity_months (migratie activiteiten_bladeren, ADR 0019).
import type { Sport } from "./connectors/types";

/**
 * Label voor een snelheidsfilter (grenzen in km/u): "25–27,5 km/u", of als tempo bij lopen en wandelen
 * ("5:00–5:15 /km", sneller eerst).
 */
export function speedFilterLabel(min?: number, max?: number, sport?: Sport): string {
  if (sport === "run" || sport === "walk" || sport === "hike") {
    const pace = (kmh: number) => {
      const s = Math.round(3600 / kmh);
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    };
    if (!min && max !== undefined) return `${pace(max)}+ /km`;
    if (max === undefined) return `< ${pace(min ?? 0)} /km`;
    return `${pace(max)}–${pace(min!)} /km`;
  }
  const n = (v: number) => v.toLocaleString("nl-NL", { maximumFractionDigits: 1 });
  if (max === undefined) return `${n(min ?? 0)}+ km/u`;
  if (!min) return `< ${n(max)} km/u`;
  return `${n(min)}–${n(max)} km/u`;
}

/** Labels waarop je kunt filteren. Volgorde = volgorde van de knoppen. */
export const LABELS = ["record", "wedstrijd", "evenement", "favoriet", "route", "vaker"] as const;
export type Label = (typeof LABELS)[number];

export const LABEL_TEXT: Record<Label, string> = {
  record: "Records",
  wedstrijd: "Wedstrijden",
  evenement: "Evenementen",
  favoriet: "Favorieten",
  route: "Opgeslagen route",
  vaker: "Vaker gedaan",
};

export const LABEL_TITLE: Record<Label, string> = {
  record: "Activiteiten met een PR, je langste of je meeste hoogtemeters tot dan toe",
  wedstrijd: "Gemarkeerd als wedstrijd (in Rondje of in Garmin)",
  evenement: "Gemarkeerd als evenement, zoals een toertocht",
  favoriet: "Met een ster gemarkeerd",
  route: "Volgt een route die je hebt opgeslagen",
  vaker: "Rondjes die je meer dan één keer hebt gedaan",
};

/** Activiteiten per keer laden (eerste pagina en elke volgende bij het scrollen). */
export const PAGE_SIZE = 30;

const SPORTS: Sport[] = ["ride", "run", "swim", "walk", "hike", "other"];

export interface ActivityFilter {
  sport?: Sport;
  /** Afstand in km: ondergrens (inclusief) en bovengrens (exclusief). */
  minKm?: number;
  maxKm?: number;
  /** Zoeken in de naam. */
  q?: string;
  labels: Label[];
  /** Alleen dit rondje (route_group). */
  group?: string;
  /** Gemiddelde snelheid in km/u: ondergrens (inclusief) en bovengrens (exclusief). Vanuit Inzichten. */
  minKmh?: number;
  maxKmh?: number;
  /** Gestart binnen `km` van dit punt. Vanuit Inzichten → Plekken. */
  near?: { lng: number; lat: number; km: number };
  /** Naam van die plek, alleen om te tonen. */
  place?: string;
}

/** Afstandsknoppen per soort sport. [min, max) in km; max undefined = en langer. */
export function distanceBuckets(sport?: Sport): [number, number | undefined][] {
  if (sport === "run" || sport === "walk" || sport === "hike") {
    return [[0, 5], [5, 10], [10, 21], [21, 42], [42, undefined]];
  }
  if (sport === "swim") return [[0, 1], [1, 2], [2, 4], [4, undefined]];
  return [[0, 25], [25, 50], [50, 100], [100, 150], [150, undefined]];
}

export function distanceLabel(min?: number, max?: number): string {
  const n = (v: number) => v.toLocaleString("nl-NL");
  if (max === undefined) return `${n(min ?? 0)}+ km`;
  if (!min) return `< ${n(max)} km`;
  return `${n(min)}–${n(max)} km`;
}

type Params = Record<string, string | string[] | undefined> | URLSearchParams;

function get(p: Params, key: string): string | undefined {
  if (p instanceof URLSearchParams) return p.get(key) ?? undefined;
  const v = p[key];
  return Array.isArray(v) ? v[0] : v;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** URL (?sport=ride&afstand=50-100&toon=record,favoriet&q=rondje&rondje=<id>) → filter. Onzin wordt genegeerd. */
export function parseFilter(p: Params): ActivityFilter {
  const f: ActivityFilter = { labels: [] };
  const sport = get(p, "sport");
  if (sport && (SPORTS as string[]).includes(sport)) f.sport = sport as Sport;
  const m = get(p, "afstand")?.match(/^(\d+(?:\.\d+)?)?-(\d+(?:\.\d+)?)?$/);
  if (m && (m[1] || m[2])) {
    if (m[1] && Number(m[1]) > 0) f.minKm = Number(m[1]);
    if (m[2]) f.maxKm = Number(m[2]);
  }
  const q = get(p, "q")?.trim().slice(0, 80);
  if (q) f.q = q;
  const toon = get(p, "toon");
  if (toon) f.labels = LABELS.filter((l) => toon.split(",").includes(l));
  const group = get(p, "rondje");
  if (group && UUID.test(group)) f.group = group.toLowerCase();
  const v = get(p, "snelheid")?.match(/^(\d+(?:\.\d+)?)?-(\d+(?:\.\d+)?)?$/);
  if (v && (v[1] || v[2])) {
    if (v[1] && Number(v[1]) > 0) f.minKmh = Number(v[1]);
    if (v[2]) f.maxKmh = Number(v[2]);
  }
  const bij = get(p, "bij")?.split(",").map(Number);
  if (bij && bij.length >= 2 && bij.every(Number.isFinite) && Math.abs(bij[0]) <= 180 && Math.abs(bij[1]) <= 90) {
    f.near = { lng: bij[0], lat: bij[1], km: Math.min(50, Math.max(0.1, bij[2] || 2)) };
    const place = get(p, "plek")?.trim().slice(0, 60);
    if (place) f.place = place;
  }
  return f;
}

/** Filter → URL-parameters (zonder lege waarden), in vaste volgorde. */
export function filterParams(f: ActivityFilter): URLSearchParams {
  const p = new URLSearchParams();
  if (f.sport) p.set("sport", f.sport);
  if (f.minKm !== undefined || f.maxKm !== undefined) p.set("afstand", `${f.minKm ?? 0}-${f.maxKm ?? ""}`);
  if (f.labels.length) p.set("toon", LABELS.filter((l) => f.labels.includes(l)).join(","));
  if (f.q) p.set("q", f.q);
  if (f.group) p.set("rondje", f.group);
  if (f.minKmh !== undefined || f.maxKmh !== undefined) p.set("snelheid", `${f.minKmh ?? 0}-${f.maxKmh ?? ""}`);
  if (f.near) {
    const r = (x: number, d: number) => Number(x.toFixed(d));
    p.set("bij", `${r(f.near.lng, 4)},${r(f.near.lat, 4)},${r(f.near.km, 1)}`);
    if (f.place) p.set("plek", f.place);
  }
  return p;
}

/** Link naar de lijst met dit filter (en eventueel een maand om naartoe te springen). */
export function filterHref(f: ActivityFilter, month?: string): string {
  const p = filterParams(f);
  if (month) p.set("tot", month);
  const s = p.toString();
  return s ? `/?${s}` : "/";
}

export function isFiltered(f: ActivityFilter): boolean {
  return !!(
    f.sport ||
    f.minKm !== undefined ||
    f.maxKm !== undefined ||
    f.q ||
    f.labels.length ||
    f.group ||
    f.minKmh !== undefined ||
    f.maxKmh !== undefined ||
    f.near
  );
}

export function toggleLabel(f: ActivityFilter, l: Label): ActivityFilter {
  return { ...f, labels: f.labels.includes(l) ? f.labels.filter((x) => x !== l) : [...f.labels, l] };
}

/** Filter → jsonb voor search_activities / activity_months. */
export function filterToRpc(f: ActivityFilter): Record<string, string | number | boolean> {
  const r: Record<string, string | number | boolean> = {};
  if (f.sport) r.sport = f.sport;
  if (f.minKm !== undefined) r.min_m = f.minKm * 1000;
  if (f.maxKm !== undefined) r.max_m = f.maxKm * 1000;
  if (f.q) r.q = f.q;
  if (f.group) r.group = f.group;
  if (f.minKmh !== undefined) r.min_mps = f.minKmh / 3.6;
  if (f.maxKmh !== undefined) r.max_mps = f.maxKmh / 3.6;
  if (f.near) {
    r.near_lng = f.near.lng;
    r.near_lat = f.near.lat;
    r.near_m = f.near.km * 1000;
  }
  const has = (l: Label) => f.labels.includes(l);
  if (has("record")) r.record = true;
  if (has("favoriet")) r.favorite = true;
  if (has("route")) r.route = true;
  if (has("vaker")) r.repeat = true;
  if (has("wedstrijd") && has("evenement")) r.event = "any";
  else if (has("wedstrijd")) r.event = "race";
  else if (has("evenement")) r.event = "event";
  return r;
}

// ---------- Tijdlijn ----------

/** "2017-06" → geldige maand, anders undefined. */
export function parseMonth(v?: string): string | undefined {
  const m = v?.match(/^(\d{4})-(\d{2})$/);
  if (!m) return undefined;
  const month = Number(m[2]);
  return month >= 1 && month <= 12 && Number(m[1]) >= 1970 ? v : undefined;
}

/**
 * Begin van de maand ná "jjjj-mm" in Nederlandse tijd, als ISO-tijd. Alles daarvóór = t/m die maand.
 * De zomertijd wisselt op de laatste zondag van maart en oktober, dus de 1e van april t/m oktober is +02:00.
 */
export function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const offset = nm >= 4 && nm <= 10 ? "+02:00" : "+01:00";
  return new Date(`${ny}-${String(nm).padStart(2, "0")}-01T00:00:00${offset}`).toISOString();
}

/** Maand ("jjjj-mm") van een tijdstip, in Nederlandse tijd. */
export function monthKey(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "Europe/Amsterdam" }).slice(0, 7);
}

const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
const MONTHS_LONG = [
  "januari", "februari", "maart", "april", "mei", "juni",
  "juli", "augustus", "september", "oktober", "november", "december",
];

/** "2017-06" → "jun" of "juni 2017". */
export function monthName(month: string, long = false): string {
  const [y, m] = month.split("-").map(Number);
  return long ? `${MONTHS_LONG[m - 1]} ${y}` : MONTHS[m - 1];
}

export interface MonthRow {
  /** "2017-06-01" uit de database. */
  month: string;
  activities: number;
  distance_m: number;
}

export interface TimelineYear {
  year: number;
  activities: number;
  distance_m: number;
  /** Twaalf maanden (jan..dec); 0 activiteiten = niets gedaan. */
  months: { key: string; activities: number; distance_m: number }[];
}

/** Maandtotalen → jaren (nieuwste eerst) met alle twaalf maanden. */
export function buildTimeline(rows: MonthRow[]): TimelineYear[] {
  const years = new Map<number, TimelineYear>();
  for (const r of rows) {
    const key = r.month.slice(0, 7);
    const y = Number(key.slice(0, 4));
    let ty = years.get(y);
    if (!ty) {
      ty = {
        year: y,
        activities: 0,
        distance_m: 0,
        months: MONTHS.map((_, i) => ({ key: `${y}-${String(i + 1).padStart(2, "0")}`, activities: 0, distance_m: 0 })),
      };
      years.set(y, ty);
    }
    const m = ty.months[Number(key.slice(5, 7)) - 1];
    m.activities += r.activities;
    m.distance_m += r.distance_m;
    ty.activities += r.activities;
    ty.distance_m += r.distance_m;
  }
  return [...years.values()].sort((a, b) => b.year - a.year);
}

/** Totalen van één maand uit de maandrijen (voor de kopjes in de lijst). */
export function monthTotals(rows: MonthRow[]): Map<string, MonthRow> {
  return new Map(rows.map((r) => [r.month.slice(0, 7), r]));
}
