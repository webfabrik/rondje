/**
 * Wahoo-connector via de Cloud API (OAuth2, één app voor alle gebruikers).
 * Nieuwe ritten komen binnen via een webhook; de lijst ophalen is voor de geschiedenis en als vangnet.
 * Zie docs/help/wahoo.md en docs/adr/0026-wahoo-via-cloud-api.md.
 */
import { parseFit } from "./fit.ts";
import type { NormalizedActivity, Sport } from "./types.ts";

const BASE_URL = "https://api.wahooligan.com";
const SCOPES = "user_read workouts_read offline_data";
/** Per run maximaal zoveel ritten downloaden (tijds- en rekenlimiet van Supabase-functies). */
export const WAHOO_MAX_PER_RUN = 10;
const PAGE_SIZE = 30;
/** Hooguit zoveel lijstverzoeken per run: Wahoo's limiet geldt voor alle gebruikers samen. */
const MAX_PAGES_PER_RUN = 3;
/** Zo lang wachten we op het .FIT-bestand voordat we genoegen nemen met de samenvatting. */
const FILE_GRACE_MS = 24 * 3600_000;

export type WahooErrorKind = "auth" | "rate_limit" | "source_down" | "other";

export function classifyWahooStatus(status?: number): WahooErrorKind {
  if (status === 401 || status === 403) return "auth";
  if (status === 429) return "rate_limit";
  if (status !== undefined && status >= 500) return "source_down";
  return "other";
}

function friendlyMessage(kind: WahooErrorKind, status?: number): string {
  const code = status ? ` (${status})` : "";
  switch (kind) {
    case "auth":
      return "Rondje heeft geen toegang meer tot je Wahoo-account. Koppel Wahoo opnieuw bij Instellingen → Koppelingen.";
    case "rate_limit":
      return "Wahoo vraagt ons even te wachten (te veel verzoeken). We proberen het automatisch opnieuw.";
    case "source_down":
      return `Wahoo gaf een serverfout${code}. Dat is meestal tijdelijk; we proberen het automatisch opnieuw.`;
    default:
      return `Ophalen bij Wahoo mislukte${code}. We proberen het automatisch opnieuw.`;
  }
}

export class WahooError extends Error {
  readonly status?: number;
  readonly kind: WahooErrorKind;
  /** Technisch detail voor de logs. Bevat nooit tokens, codes of het antwoord van het token-endpoint. */
  readonly detail: string;
  constructor(status?: number, detail = "", kind: WahooErrorKind = classifyWahooStatus(status)) {
    super(friendlyMessage(kind, status));
    this.status = status;
    this.kind = kind;
    this.detail = detail;
  }
}

// ---------- Koppelen en tokens ----------

export interface WahooCredentials {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

/** Adres waar de gebruiker Wahoo toestemming geeft. */
export function wahooAuthorizeUrl(c: WahooCredentials, state: string): string {
  const url = new URL("/oauth/authorize", BASE_URL);
  url.searchParams.set("client_id", c.clientId);
  url.searchParams.set("redirect_uri", c.redirectUri);
  url.searchParams.set("scope", SCOPES);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  return url.toString();
}

export interface WahooTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

async function requestTokens(params: Record<string, string>, fetchFn: typeof fetch, now: Date): Promise<WahooTokens> {
  const res = await fetchFn(`${BASE_URL}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams(params).toString(),
  });
  if (!res.ok) {
    // Alleen de OAuth-foutcode lezen, nooit het hele antwoord loggen.
    const code = String(((await res.json().catch(() => ({}))) as { error?: unknown }).error ?? "").slice(0, 40);
    // invalid_client = onze eigen sleutels kloppen niet: dat is niet de schuld van de koppeling van de gebruiker.
    const kind = code === "invalid_client" ? "other" : code === "invalid_grant" ? "auth" : classifyWahooStatus(res.status);
    throw new WahooError(res.status, `POST token (${params.grant_type}) -> ${res.status} ${code}`, kind);
  }
  const d = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
  if (!d.access_token || !d.refresh_token) throw new WahooError(undefined, "token-antwoord onvolledig");
  return {
    accessToken: d.access_token,
    refreshToken: d.refresh_token,
    expiresAt: new Date(now.getTime() + (d.expires_in ?? 7200) * 1000),
  };
}

export function exchangeWahooCode(code: string, c: WahooCredentials, fetchFn: typeof fetch = fetch, now = new Date()) {
  return requestTokens(
    { grant_type: "authorization_code", code, client_id: c.clientId, client_secret: c.clientSecret, redirect_uri: c.redirectUri },
    fetchFn,
    now,
  );
}

export function refreshWahooTokens(refreshToken: string, c: WahooCredentials, fetchFn: typeof fetch = fetch, now = new Date()) {
  return requestTokens(
    { grant_type: "refresh_token", refresh_token: refreshToken, client_id: c.clientId, client_secret: c.clientSecret },
    fetchFn,
    now,
  );
}

/** Opslag van de tokens van één koppeling (Vault). */
export interface WahooTokenStore {
  access(): Promise<{ token: string; expiresAt: Date | null } | null>;
  refresh(): Promise<string | null>;
  /** Beide tokens in één transactie bewaren: een refresh-token werkt maar één keer. */
  save(t: WahooTokens): Promise<void>;
  /** Mag ik nu vernieuwen? False als een andere run daar net mee bezig is. */
  claimRefresh(): Promise<boolean>;
}

/** Geldig access-token, zo nodig vernieuwd. `rejected` = een token dat Wahoo net weigerde. */
export async function wahooAccessToken(
  store: WahooTokenStore,
  c: WahooCredentials,
  opts: { rejected?: string; fetchFn?: typeof fetch; waitMs?: number } = {},
): Promise<string> {
  const usable = async () => {
    const t = await store.access();
    const fresh = t && t.token !== opts.rejected && (t.expiresAt?.getTime() ?? 0) > Date.now() + 60_000;
    return fresh ? t.token : null;
  };
  for (let i = 0; i < 6; i++) {
    const current = await usable();
    if (current) return current;
    if (await store.claimRefresh()) {
      const justSaved = await usable(); // een andere run kan net klaar zijn
      if (justSaved) return justSaved;
      const refreshToken = await store.refresh();
      if (!refreshToken) throw new WahooError(undefined, "geen refresh-token opgeslagen", "auth");
      const t = await refreshWahooTokens(refreshToken, c, opts.fetchFn);
      // Eerst bewaren, dan pas gebruiken: bij het eerste gebruik trekt Wahoo de oude tokens in.
      await store.save(t);
      return t.accessToken;
    }
    await new Promise((r) => setTimeout(r, opts.waitMs ?? 1500));
  }
  throw new WahooError(undefined, "wachten op tokenvernieuwing duurde te lang");
}

/** Wahoo's eigen gebruikers-id: daarmee herkennen we van wie een webhook is. */
export async function wahooUserId(token: string, fetchFn: typeof fetch = fetch): Promise<string> {
  const res = await fetchFn(`${BASE_URL}/v1/user`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new WahooError(res.status, `GET /v1/user -> ${res.status}`);
  const { id } = (await res.json()) as { id?: number | string };
  if (id === undefined || id === null) throw new WahooError(undefined, "gebruiker zonder id");
  return String(id);
}

/** Zeg de toestemming bij Wahoo op. Al weg (401/404) is ook goed. */
export async function revokeWahoo(token: string, fetchFn: typeof fetch = fetch): Promise<void> {
  const res = await fetchFn(`${BASE_URL}/v1/permissions`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok && res.status !== 401 && res.status !== 404) {
    throw new WahooError(res.status, `DELETE /v1/permissions -> ${res.status}`);
  }
}

// ---------- Ritten ----------

/** Getallen komen als tekst ("24909.71"). */
type Num = string | number | null;

export interface WahooSummary {
  ascent_accum?: Num;
  cadence_avg?: Num;
  calories_accum?: Num;
  distance_accum?: Num;
  duration_active_accum?: Num;
  duration_total_accum?: Num;
  heart_rate_avg?: Num;
  power_avg?: Num;
  power_bike_np_last?: Num;
  speed_avg?: Num;
  time_zone?: string | null;
  file?: { url?: string | null } | null;
}

export interface WahooWorkout {
  id: number | string;
  starts?: string;
  name?: string | null;
  workout_type_id?: number | null;
  /** Leeg zolang de rit alleen gepland is of nog verwerkt wordt. */
  workout_summary?: WahooSummary | null;
}

const num = (v: Num | undefined): number | undefined => {
  if (v === null || v === undefined || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};
/** Wahoo stuurt 0 als er geen sensor was. */
const pos = (v: Num | undefined) => num(v) || undefined;

/** workout_type_id -> onze sport (tabel "Workout Types" in de Wahoo-documentatie). */
const TYPES: Record<number, [Sport, string?]> = {
  0: ["ride"], 11: ["ride", "cyclocross"], 12: ["ride", "indoor_cycling"], 13: ["ride", "mountain_biking"],
  14: ["ride", "recumbent"], 15: ["ride", "road_biking"], 16: ["ride", "track_cycling"], 21: ["ride", "indoor_cycling"],
  49: ["ride", "indoor_cycling"], 61: ["ride", "indoor_cycling"], 64: ["ride", "e_biking"],
  68: ["ride", "indoor_cycling"], 70: ["ride", "hand_cycling"],
  1: ["run"], 3: ["run", "track_running"], 4: ["run", "trail_running"], 5: ["run", "treadmill_running"],
  19: ["run", "treadmill_running"], 67: ["run"], 71: ["run", "treadmill_running"],
  6: ["walk"], 7: ["walk"], 8: ["walk"], 56: ["walk"], 9: ["hike"], 10: ["hike"],
  25: ["swim", "lap_swimming"], 26: ["swim", "open_water"],
  20: ["other", "elliptical"], 22: ["other", "indoorRowing"], 66: ["other", "yoga"],
};

export function wahooSport(typeId?: number | null): { sport: Sport; subSport?: string } {
  const [sport, subSport] = (typeId !== null && typeId !== undefined && TYPES[typeId]) || ["other" as const];
  return { sport, subSport };
}

const wahooExtra = (w: WahooWorkout) => ({ wahooType: w.workout_type_id ?? undefined, wahooName: w.name ?? undefined });

function wahooStart(w: WahooWorkout): Date | null {
  const t = Date.parse(w.starts ?? "");
  return Number.isNaN(t) ? null : new Date(t);
}

/** Activiteit uit alleen de samenvatting, als er geen (leesbaar) .FIT is. */
export function wahooSummary(w: WahooWorkout): NormalizedActivity | null {
  const s = w.workout_summary;
  const startTime = wahooStart(w);
  const moving = pos(s?.duration_active_accum);
  if (!s || !startTime || !moving) return null;
  const { sport, subSport } = wahooSport(w.workout_type_id);
  return {
    sourceId: String(w.id),
    sport,
    subSport,
    startTime,
    timezone: s.time_zone ?? undefined,
    elapsedTimeS: pos(s.duration_total_accum) ?? moving,
    movingTimeS: moving,
    distanceM: pos(s.distance_accum),
    elevationGainM: num(s.ascent_accum),
    avgSpeedMps: pos(s.speed_avg),
    avgHeartRate: pos(s.heart_rate_avg),
    avgCadence: pos(s.cadence_avg),
    avgPowerW: pos(s.power_avg),
    normalizedPowerW: pos(s.power_bike_np_last),
    calories: pos(s.calories_accum),
    extra: { ...wahooExtra(w), summaryOnly: true },
  };
}

/** Alleen bestanden van Wahoo zelf ophalen: het adres kan uit een webhook komen. */
export function isWahooFileUrl(raw: string): boolean {
  if (!URL.canParse(raw)) return false;
  const u = new URL(raw);
  return u.protocol === "https:" && (u.hostname === "wahooligan.com" || u.hostname.endsWith(".wahooligan.com"));
}

/**
 * Haal het .FIT-bestand op en maak er een activiteit van. Het bestand staat los van de API: er is geen token voor
 * nodig en het telt niet mee voor de limieten. Null = nog niets om op te slaan (gepland, of bestand nog onderweg).
 */
export async function downloadWahooWorkout(
  w: WahooWorkout,
  fetchFn: typeof fetch = fetch,
  now = new Date(),
): Promise<NormalizedActivity | null> {
  if (!w.workout_summary) return null;
  const start = wahooStart(w);
  const fallback = () => (start && now.getTime() - start.getTime() > FILE_GRACE_MS ? wahooSummary(w) : null);
  const url = w.workout_summary.file?.url;
  if (!url) return fallback();
  if (!isWahooFileUrl(url)) {
    throw new WahooError(undefined, `onverwacht bestandsadres: ${URL.canParse(url) ? new URL(url).hostname : "ongeldig"}`);
  }
  const res = await fetchFn(url);
  if (res.status === 429 || res.status >= 500) throw new WahooError(res.status, `.FIT ${w.id} -> ${res.status}`);
  if (!res.ok) {
    console.warn(`wahoo ${w.id}: .FIT -> ${res.status}`);
    return fallback();
  }
  const fit = new Uint8Array(await res.arrayBuffer());
  try {
    const parsed = parseFit(fit);
    const type = wahooSport(w.workout_type_id);
    return {
      ...parsed,
      sport: parsed.sport === "other" ? type.sport : parsed.sport,
      subSport: parsed.subSport ?? type.subSport,
      timezone: w.workout_summary.time_zone ?? undefined,
      sourceId: String(w.id),
      rawFile: { format: "fit", data: fit },
      extra: wahooExtra(w),
    };
  } catch (e) {
    console.warn(`wahoo ${w.id}: .FIT onleesbaar (${e instanceof Error ? e.message : e})`);
    return fallback();
  }
}

export interface WahooSaveDeps {
  /** Welke ritten al binnen (of door de gebruiker verwijderd) zijn. */
  isKnown: (sourceIds: string[]) => Promise<Set<string>>;
  /** Staat er rond deze starttijd al een activiteit uit een andere bron? Dan slaan we hem over. */
  existsElsewhere: (start: Date) => Promise<boolean>;
  save: (a: NormalizedActivity) => Promise<void>;
  fetchFn?: typeof fetch;
}

/** Eén rit verwerken. True = opgeslagen. */
export async function importWahooWorkout(w: WahooWorkout, deps: WahooSaveDeps): Promise<boolean> {
  const start = wahooStart(w);
  if (!w.workout_summary || !start || (await deps.existsElsewhere(start))) return false;
  const a = await downloadWahooWorkout(w, deps.fetchFn);
  if (!a) return false;
  await deps.save(a);
  return true;
}

export interface WahooCursor {
  /** Volgende pagina van de geschiedenis (nieuwste eerst). */
  page?: number;
  /** De hele geschiedenis is doorlopen; vanaf nu alleen de eerste pagina als vangnet. */
  historyDone?: boolean;
  /** Er bleef werk liggen door het maximum per run. */
  pending?: boolean;
}

const POLL_INTERVAL_MS = 6 * 3600_000;

/** Moet de cron deze koppeling nu ophalen? Na de geschiedenis hooguit elke 6 uur, want de webhook doet het echte werk. */
export function wahooDue(cursor: WahooCursor | null, lastSyncedAt: string | null, now = new Date()): boolean {
  if (!cursor?.historyDone || cursor.pending || !lastSyncedAt) return true;
  return now.getTime() - Date.parse(lastSyncedAt) >= POLL_INTERVAL_MS;
}

/**
 * Loop de ritten bij Wahoo langs, nieuwste eerst. Elke rit wordt meteen opgeslagen, zodat een afgebroken run niets
 * kwijtraakt. Komt er tijdens de geschiedenis een rit bij, dan schuiven de pagina's op en zien we er hooguit een dubbel.
 */
export async function syncWahoo(
  getToken: (rejected?: string) => Promise<string>,
  cursor: WahooCursor,
  deps: WahooSaveDeps,
): Promise<{ added: number; cursor: WahooCursor }> {
  const fetchFn = deps.fetchFn ?? fetch;
  async function list(page: number) {
    const path = `/v1/workouts?page=${page}&per_page=${PAGE_SIZE}`;
    const get = (t: string) => fetchFn(BASE_URL + path, { headers: { Authorization: `Bearer ${t}`, Accept: "application/json" } });
    const token = await getToken();
    let res = await get(token);
    if (res.status === 401) res = await get(await getToken(token));
    if (!res.ok) throw new WahooError(res.status, `GET ${path} -> ${res.status}`);
    const d = (await res.json()) as { workouts?: WahooWorkout[]; total?: number; per_page?: number };
    return { workouts: d.workouts ?? [], total: d.total ?? 0, perPage: d.per_page ?? PAGE_SIZE };
  }

  const historyDone = cursor.historyDone === true;
  let page = historyDone ? 1 : (cursor.page ?? 1);
  let added = 0;
  for (let i = 0; i < MAX_PAGES_PER_RUN; i++) {
    const { workouts, total, perPage } = await list(page);
    const known = workouts.length ? await deps.isKnown(workouts.map((w) => String(w.id))) : new Set<string>();
    for (const w of workouts) {
      if (known.has(String(w.id))) continue;
      if (added >= WAHOO_MAX_PER_RUN) return { added, cursor: historyDone ? { historyDone, pending: true } : { page } };
      if (await importWahooWorkout(w, deps)) added++;
    }
    if (historyDone || !workouts.length || page * perPage >= total) return { added, cursor: { historyDone: true } };
    page++;
  }
  return { added, cursor: { page } };
}

// ---------- Webhook ----------

/** Vergelijk zonder te verraden hoeveel tekens er kloppen. */
async function sameSecret(a: string, b: string): Promise<boolean> {
  const hash = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([hash(a), hash(b)]);
  return x.reduce((diff, v, i) => diff | (v ^ y[i]), 0) === 0;
}

export type WahooWebhook = { userId: string; workout: WahooWorkout } | "ongeldig" | "negeren";

/** Controleer de melding van Wahoo. Het geheim staat in de inhoud (`webhook_token`), niet in een header. */
export async function readWahooWebhook(body: unknown, secret: string): Promise<WahooWebhook> {
  const b = (body && typeof body === "object" ? body : {}) as {
    event_type?: string;
    webhook_token?: unknown;
    user?: { id?: number | string };
    workout_summary?: (WahooSummary & { workout?: WahooWorkout }) | null;
  };
  if (!secret || typeof b.webhook_token !== "string" || !(await sameSecret(b.webhook_token, secret))) return "ongeldig";
  const { workout, ...summary } = b.workout_summary ?? {};
  if (b.event_type !== "workout_summary" || b.user?.id === undefined || workout?.id === undefined) return "negeren";
  return { userId: String(b.user.id), workout: { ...workout, workout_summary: summary } };
}
