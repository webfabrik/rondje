/**
 * Polar-connector via AccessLink v3 (OAuth2, één app voor alle gebruikers).
 * Polar geeft alleen trainingen van ná het koppelen, en hooguit die van de laatste 30 dagen.
 * Zie docs/help/polar.md en docs/adr/0025-polar-via-accesslink.md.
 */
import { parseFit } from "./fit.ts";
import type { Connector, NormalizedActivity, Sport, SyncResult } from "./types.ts";

const AUTHORIZE_URL = "https://flow.polar.com/oauth2/authorization";
const TOKEN_URL = "https://polarremote.com/v2/oauth2/token";
const API_URL = "https://www.polaraccesslink.com/v3";
/** Per run maximaal zoveel trainingen downloaden (tijdslimiet van Supabase-functies). */
export const POLAR_MAX_PER_RUN = 15;

/** Zelfde soorten als bij Garmin; `source_down` = storing bij de bron. */
export type PolarErrorKind = "auth" | "rate_limit" | "source_down" | "other";

export function classifyPolarStatus(status?: number): PolarErrorKind {
  if (status === 401 || status === 403) return "auth";
  if (status === 429) return "rate_limit";
  if (status !== undefined && status >= 500) return "source_down";
  return "other";
}

export function friendlyPolarMessage(kind: PolarErrorKind, status?: number): string {
  const code = status ? ` (${status})` : "";
  switch (kind) {
    case "auth":
      return "Rondje heeft geen toegang meer tot je Polar-account. Koppel Polar opnieuw bij Instellingen → Koppelingen.";
    case "rate_limit":
      return "Polar vraagt ons even te wachten (te veel verzoeken). We proberen het automatisch opnieuw.";
    case "source_down":
      return `Polar gaf een serverfout${code}. Dat is meestal tijdelijk; we proberen het automatisch opnieuw.`;
    default:
      return `Ophalen bij Polar mislukte${code}. We proberen het automatisch opnieuw.`;
  }
}

export class PolarError extends Error {
  readonly status?: number;
  readonly kind: PolarErrorKind;
  /** Technisch detail voor de logs. Bevat nooit tokens, codes of het antwoord van het token-endpoint. */
  readonly detail: string;
  constructor(status?: number, detail = "") {
    const kind = classifyPolarStatus(status);
    super(friendlyPolarMessage(kind, status));
    this.status = status;
    this.kind = kind;
    this.detail = detail;
  }
}

export interface PolarCredentials {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

/** Adres waar de gebruiker Polar toestemming geeft. */
export function polarAuthorizeUrl(c: PolarCredentials, state: string): string {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", c.clientId);
  url.searchParams.set("redirect_uri", c.redirectUri);
  url.searchParams.set("state", state);
  return url.toString();
}

export interface PolarToken {
  token: string;
  /** Polars eigen gebruikers-id, nodig om de koppeling later op te zeggen. */
  userId: string;
  expiresAt: Date | null;
}

/** Wissel de code van de terugkeerpagina in voor een langlopend token (Polar kent in v3 geen refresh-tokens). */
export async function exchangePolarCode(
  code: string,
  c: PolarCredentials,
  fetchFn: typeof fetch = fetch,
  now: Date = new Date(),
): Promise<PolarToken> {
  const res = await fetchFn(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${c.clientId}:${c.clientSecret}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: c.redirectUri }).toString(),
  });
  if (!res.ok) throw new PolarError(res.status, `POST token -> ${res.status}`);
  const data = (await res.json()) as { access_token?: string; x_user_id?: number | string; expires_in?: number };
  if (!data.access_token || data.x_user_id === undefined) throw new PolarError(undefined, "token-antwoord onvolledig");
  return {
    token: data.access_token,
    userId: String(data.x_user_id),
    expiresAt: typeof data.expires_in === "number" ? new Date(now.getTime() + data.expires_in * 1000) : null,
  };
}

/** Verplicht na het koppelen: zonder registratie geeft Polar geen data. 409 = was al geregistreerd. */
export async function registerPolarUser(token: string, memberId: string, fetchFn: typeof fetch = fetch): Promise<void> {
  const res = await fetchFn(`${API_URL}/users`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ "member-id": memberId }),
  });
  if (!res.ok && res.status !== 409) throw new PolarError(res.status, `POST /users -> ${res.status}`);
}

/** Zeg de koppeling bij Polar op; het token is daarna ongeldig. Al weg (401/404) is ook goed. */
export async function deregisterPolarUser(token: string, userId: string, fetchFn: typeof fetch = fetch): Promise<void> {
  const res = await fetchFn(`${API_URL}/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok && res.status !== 401 && res.status !== 404) {
    throw new PolarError(res.status, `DELETE /users -> ${res.status}`);
  }
}

/** Training zoals `GET /v3/exercises` hem geeft (alleen wat wij gebruiken). */
export interface PolarExercise {
  id: string;
  /** Lokale tijd, zonder tijdzone. */
  start_time?: string;
  /** Minuten verschil met UTC. */
  start_time_utc_offset?: number;
  /** ISO 8601, bv. PT1H2M3.5S */
  duration?: string;
  distance?: number;
  calories?: number;
  heart_rate?: { average?: number; maximum?: number };
  sport?: string;
  detailed_sport_info?: string;
  device?: string;
}

/** De oude endpoints gebruiken koppeltekens, de nieuwe liggende streepjes: maak er één vorm van. */
export function normalizeKeys<T>(raw: Record<string, unknown>): T {
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.replaceAll("-", "_"), v])) as T;
}

export function polarStart(e: PolarExercise): Date | null {
  if (!e.start_time) return null;
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(e.start_time);
  const t = Date.parse(hasZone ? e.start_time : `${e.start_time}Z`);
  if (Number.isNaN(t)) return null;
  return new Date(hasZone ? t : t - (e.start_time_utc_offset ?? 0) * 60_000);
}

export function isoDurationSeconds(d?: string): number | undefined {
  const m = d?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/);
  if (!m || d === "PT") return undefined;
  return Math.round(Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0));
}

/** Polars sport is preciezer in detailed_sport_info (bv. TRAIL_RUNNING, ROAD_BIKING). */
export function polarSport(e: PolarExercise): { sport: Sport; subSport?: string } | null {
  const key = (e.detailed_sport_info ?? e.sport)?.toLowerCase();
  if (!key) return null;
  const sub = (plain: string) => (key === plain ? undefined : key);
  if (key.includes("running")) return { sport: "run", subSport: sub("running") };
  if (key.includes("cycling") || key.includes("biking")) return { sport: "ride", subSport: sub("cycling") };
  if (key.includes("swimming")) return { sport: "swim", subSport: sub("swimming") };
  if (key.includes("hiking")) return { sport: "hike" };
  if (key.includes("walking")) return { sport: "walk" };
  return { sport: "other", subSport: sub("other") };
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

function polarExtra(e: PolarExercise): Record<string, unknown> {
  return { polarSport: e.detailed_sport_info ?? e.sport, polarDevice: e.device };
}

/** Activiteit uit alleen de samenvatting, als Polar geen (leesbaar) .FIT heeft. */
export function polarSummary(e: PolarExercise): NormalizedActivity | null {
  const startTime = polarStart(e);
  if (!startTime) return null;
  const duration = isoDurationSeconds(e.duration);
  const distance = num(e.distance);
  return {
    sport: "other",
    ...polarSport(e),
    sourceId: e.id,
    startTime,
    elapsedTimeS: duration,
    movingTimeS: duration,
    distanceM: distance,
    avgSpeedMps: distance && duration ? distance / duration : undefined,
    avgHeartRate: num(e.heart_rate?.average),
    maxHeartRate: num(e.heart_rate?.maximum),
    calories: num(e.calories),
    extra: { ...polarExtra(e), summaryOnly: true },
  };
}

export interface PolarDeps {
  /** Welke trainingen al binnen (of door de gebruiker verwijderd) zijn. */
  isKnown: (sourceIds: string[]) => Promise<Set<string>>;
  /** Staat er rond deze starttijd al een activiteit uit een andere bron? Dan slaan we hem over. */
  existsElsewhere: (start: Date) => Promise<boolean>;
  fetchFn?: typeof fetch;
}

export function polarConnector(deps: PolarDeps): Connector {
  const fetchFn = deps.fetchFn ?? fetch;

  async function get(token: string, path: string, accept: string): Promise<Response> {
    const res = await fetchFn(API_URL + path, { headers: { Authorization: `Bearer ${token}`, Accept: accept } });
    if (!res.ok) throw new PolarError(res.status, `GET ${path} -> ${res.status}`);
    return res;
  }

  async function download(token: string, e: PolarExercise): Promise<NormalizedActivity | null> {
    try {
      const res = await get(token, `/exercises/${encodeURIComponent(e.id)}/fit`, "*/*");
      const fit = new Uint8Array(await res.arrayBuffer());
      const parsed = parseFit(fit);
      return { ...parsed, ...polarSport(e), sourceId: e.id, rawFile: { format: "fit", data: fit }, extra: polarExtra(e) };
    } catch (err) {
      // Toegang ingetrokken, te veel verzoeken of storing: de run stoppen. Anders is alleen dit bestand het probleem.
      if (err instanceof PolarError && err.kind !== "other") throw err;
      console.warn(`polar ${e.id}: geen bruikbaar .FIT (${err instanceof PolarError ? err.detail : err}), alleen samenvatting`);
      return polarSummary(e);
    }
  }

  return {
    providerId: "polar",
    async fetchNew(token): Promise<SyncResult> {
      const res = await get(token, "/exercises", "application/json");
      const text = await res.text(); // leeg (204) als er niets is
      const list = (text ? JSON.parse(text) : []) as Record<string, unknown>[];
      const exercises = list.map((x) => normalizeKeys<PolarExercise>(x));
      const known = await deps.isKnown(exercises.map((e) => e.id));
      const fresh = exercises
        .filter((e) => !known.has(e.id))
        .sort((a, b) => (polarStart(a)?.getTime() ?? 0) - (polarStart(b)?.getTime() ?? 0));

      const activities: NormalizedActivity[] = [];
      for (const e of fresh) {
        if (activities.length >= POLAR_MAX_PER_RUN) break; // de rest komt bij de volgende run
        const start = polarStart(e);
        if (start && (await deps.existsElsewhere(start))) continue;
        const a = await download(token, e);
        if (a) activities.push(a);
      }
      // Polar geeft altijd de hele lijst van 30 dagen, dus een cursor is niet nodig.
      return { activities, nextCursor: {} };
    },
  };
}
