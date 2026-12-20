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
  /** Juist verbergen (chip twee keer getikt): deze sport, deze afstand, deze labels. */
  notSport?: Sport;
  notMinKm?: number;
  notMaxKm?: number;
  notLabels?: Label[];
}

/** Stand van een filterknop. Tikken gaat rond: uit → alleen deze → zonder deze → uit. */
export type ChipState = "alleen" | "zonder" | null;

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
  const sport = parseSport(get(p, "sport"));
  if (sport) f.sport = sport;
  const [min, max] = parseKm(get(p, "afstand"));
  if (min !== undefined) f.minKm = min;
  if (max !== undefined) f.maxKm = max;
  // Verbergen kan niet tegelijk met "alleen" op hetzelfde onderdeel.
  const notSport = parseSport(get(p, "zonder-sport"));
  if (notSport && !f.sport) f.notSport = notSport;
  const [nMin, nMax] = parseKm(get(p, "zonder-afstand"));
  if ((nMin !== undefined || nMax !== undefined) && f.minKm === undefined && f.maxKm === undefined) {
    if (nMin !== undefined) f.notMinKm = nMin;
    if (nMax !== undefined) f.notMaxKm = nMax;
  }
  const q = get(p, "q")?.trim().slice(0, 80);
  if (q) f.q = q;
  const toon = get(p, "toon");
  if (toon) f.labels = LABELS.filter((l) => toon.split(",").includes(l));
  const zonder = get(p, "zonder");
  const notLabels = zonder ? LABELS.filter((l) => zonder.split(",").includes(l) && !f.labels.includes(l)) : [];
  if (notLabels.length) f.notLabels = notLabels;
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

function parseSport(v?: string): Sport | undefined {
  return v && (SPORTS as string[]).includes(v) ? (v as Sport) : undefined;
}

/** "50-100", "0-25" of "150-" → [min, max] in km (min 0 = geen ondergrens). */
function parseKm(v?: string): [number | undefined, number | undefined] {
  const m = v?.match(/^(\d+(?:\.\d+)?)?-(\d+(?:\.\d+)?)?$/);
  if (!m || !(m[1] || m[2])) return [undefined, undefined];
  return [m[1] && Number(m[1]) > 0 ? Number(m[1]) : undefined, m[2] ? Number(m[2]) : undefined];
}

/** Filter → URL-parameters (zonder lege waarden), in vaste volgorde. */
export function filterParams(f: ActivityFilter): URLSearchParams {
  const p = new URLSearchParams();
  if (f.sport) p.set("sport", f.sport);
  if (f.minKm !== undefined || f.maxKm !== undefined) p.set("afstand", `${f.minKm ?? 0}-${f.maxKm ?? ""}`);
  if (f.labels.length) p.set("toon", LABELS.filter((l) => f.labels.includes(l)).join(","));
  if (f.notSport) p.set("zonder-sport", f.notSport);
  if (f.notMinKm !== undefined || f.notMaxKm !== undefined) p.set("zonder-afstand", `${f.notMinKm ?? 0}-${f.notMaxKm ?? ""}`);
  if (f.notLabels?.length) p.set("zonder", LABELS.filter((l) => f.notLabels!.includes(l)).join(","));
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
    f.sport || f.minKm !== undefined || f.maxKm !== undefined || f.q || f.labels.length || f.group ||
    f.notSport || f.notMinKm !== undefined || f.notMaxKm !== undefined || f.notLabels?.length ||
    f.minKmh !== undefined || f.maxKmh !== undefined || f.near
  );
}

/** Aantal actieve filters op de Filters-knop (sport, afstand en elk label tellen één keer). */
export function activeFilterCount(f: ActivityFilter): number {
  const km = f.minKm !== undefined || f.maxKm !== undefined || f.notMinKm !== undefined || f.notMaxKm !== undefined;
  return (f.sport || f.notSport ? 1 : 0) + (km ? 1 : 0) + f.labels.length + (f.notLabels?.length ?? 0);
}

const next = (s: ChipState): ChipState => (s === null ? "alleen" : s === "alleen" ? "zonder" : null);

export function sportState(f: ActivityFilter, s: Sport): ChipState {
  return f.sport === s ? "alleen" : f.notSport === s ? "zonder" : null;
}

/** Sport-knop tikken. De afstandsknoppen horen bij de sport, dus een gekozen afstand vervalt. */
export function cycleSport(f: ActivityFilter, s: Sport): ActivityFilter {
  const st = next(sportState(f, s));
  return {
    ...f,
    sport: st === "alleen" ? s : undefined,
    notSport: st === "zonder" ? s : undefined,
    minKm: undefined,
    maxKm: undefined,
    notMinKm: undefined,
    notMaxKm: undefined,
  };
}

export function kmState(f: ActivityFilter, [min, max]: [number, number | undefined]): ChipState {
  const is = (a: number | undefined, b: number | undefined) =>
    (a !== undefined || b !== undefined) && (a ?? 0) === min && b === max;
  return is(f.minKm, f.maxKm) ? "alleen" : is(f.notMinKm, f.notMaxKm) ? "zonder" : null;
}

export function cycleKm(f: ActivityFilter, bucket: [number, number | undefined]): ActivityFilter {
  const st = next(kmState(f, bucket));
  const [min, max] = bucket;
  return {
    ...f,
    minKm: st === "alleen" ? min || undefined : undefined,
    maxKm: st === "alleen" ? max : undefined,
    notMinKm: st === "zonder" ? min || undefined : undefined,
    notMaxKm: st === "zonder" ? max : undefined,
  };
}

export function labelState(f: ActivityFilter, l: Label): ChipState {
  return f.labels.includes(l) ? "alleen" : f.notLabels?.includes(l) ? "zonder" : null;
}

export function cycleLabel(f: ActivityFilter, l: Label): ActivityFilter {
  const st = next(labelState(f, l));
  const labels = f.labels.filter((x) => x !== l);
  const notLabels = (f.notLabels ?? []).filter((x) => x !== l);
  if (st === "alleen") labels.push(l);
  if (st === "zonder") notLabels.push(l);
  const out: ActivityFilter = { ...f, labels, notLabels };
  if (!notLabels.length) delete out.notLabels;
  return out;
}

/** Label aan of uit (zonder de "verbergen"-stand). */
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
  // Verbergen (migratie filters_verbergen).
  if (f.notSport) r.not_sport = f.notSport;
  if (f.notMinKm !== undefined || f.notMaxKm !== undefined) {
    r.not_min_m = (f.notMinKm ?? 0) * 1000;
    if (f.notMaxKm !== undefined) r.not_max_m = f.notMaxKm * 1000;
  }
  const not = (l: Label) => !!f.notLabels?.includes(l);
  if (not("record")) r.not_record = true;
  if (not("favoriet")) r.not_favorite = true;
  if (not("route")) r.not_route = true;
  if (not("vaker")) r.not_repeat = true;
  if (not("wedstrijd") && not("evenement")) r.not_event = "any";
  else if (not("wedstrijd")) r.not_event = "race";
  else if (not("evenement")) r.not_event = "event";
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
