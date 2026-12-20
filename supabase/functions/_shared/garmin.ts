/**
 * Garmin-connector via de Garmin Connect Personal API (persoonlijke API-sleutel).
 * Endpoints volgens Garmins eigen client: github.com/garmin/connect-personal-api-python
 */
import { unzipSync } from "fflate";
import { parseFit } from "./fit.ts";
import type { Connector, NormalizedActivity, SyncResult } from "./types.ts";

const BASE_URL = "https://personal.connectapi.garmin.com";
const TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";
const PAGE_SIZE = 50;
/** Eerste keer: zoveel dagen terug ophalen. */
export const INITIAL_DAYS = 90;
/** Per run maximaal zoveel activiteiten downloaden (Supabase-functies hebben een tijdslimiet). */
export const MAX_PER_RUN = 15;

/** Soort fout, bepaalt wat de gebruiker moet doen (zie docs/help/garmin.md). */
export type GarminErrorKind = "auth" | "rate_limit" | "garmin_down" | "other";
/** Bij welke stap het misging: sleutel inwisselen voor een token, of data ophalen. */
export type GarminStage = "token" | "data";

export function classifyStatus(status?: number): GarminErrorKind {
  if (status === 401 || status === 403) return "auth";
  if (status === 429) return "rate_limit";
  if (status !== undefined && status >= 500) return "garmin_down";
  return "other";
}

/** Begrijpelijke uitleg voor in de app. Technische details gaan naar de logs en sync_runs. */
export function friendlyGarminMessage(kind: GarminErrorKind, stage: GarminStage, status?: number): string {
  const code = status ? ` (${status})` : "";
  switch (kind) {
    case "auth":
      return "Garmin accepteert je API-sleutel niet meer. Hij is waarschijnlijk verlopen of verwijderd. Maak in Garmin Connect een nieuwe sleutel en plak die bij Instellingen → Koppelingen.";
    case "rate_limit":
      return "Garmin vraagt ons even te wachten (te veel verzoeken). De volgende automatische sync probeert het opnieuw; niet vaker op Nu ophalen drukken.";
    case "garmin_down":
      return stage === "token"
        ? `Garmin gaf een serverfout${code} bij het aanmelden met je sleutel. Dat is vaak tijdelijk en we proberen het automatisch opnieuw. Heb je de sleutel in Garmin Connect verwijderd of vernieuwd? Plak dan de nieuwe bij Instellingen → Koppelingen.`
        : `Garmin gaf een serverfout${code} bij het ophalen van activiteiten. Dat is meestal tijdelijk; we proberen het automatisch opnieuw.`;
    default:
      return `Ophalen bij Garmin mislukte${code}. We proberen het automatisch opnieuw.`;
  }
}

export class GarminError extends Error {
  readonly status?: number;
  readonly kind: GarminErrorKind;
  readonly stage: GarminStage;
  /** Technisch detail (pad, status, begin van Garmins antwoord) voor logs. Bevat nooit de sleutel of het token. */
  readonly detail: string;
  constructor(stage: GarminStage, status?: number, detail = "") {
    const kind = classifyStatus(status);
    super(friendlyGarminMessage(kind, stage, status));
    this.status = status;
    this.kind = kind;
    this.stage = stage;
    this.detail = detail;
  }
}

/** Kort, veilig stukje van Garmins foutantwoord voor de logs. */
async function responseSnippet(res: Response): Promise<string> {
  try {
    const text = (await res.text()).replace(/\s+/g, " ").trim();
    // Voor de zekerheid: niets wat op een JWT lijkt in de logs.
    return text.replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[token]").slice(0, 300);
  } catch {
    return "";
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Wissel de persoonlijke sleutel in voor een bearer-token. Bij een serverfout één keer opnieuw proberen. */
export async function obtainBearerToken(
  apiKey: string,
  fetchFn: typeof fetch = fetch,
  opts: { retryDelayMs?: number } = {},
): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetchFn(BASE_URL + TOKEN_PATH, {
      method: "POST",
      headers: { Accept: "*/*", Authorization: `ApiKey ${apiKey.trim()}` },
    });
    if (res.ok) return (await res.text()).trim();
    const detail = `POST ${TOKEN_PATH} -> ${res.status} ${await responseSnippet(res)}`;
    if (res.status >= 500 && attempt === 0) {
      await sleep(opts.retryDelayMs ?? 2000);
      continue;
    }
    throw new GarminError("token", res.status, detail);
  }
}

/** Verloopmoment uit de `exp`-claim van het token (zonder handtekening te controleren). */
export function tokenExpiry(token: string): Date | null {
  try {
    const part = token.split(".")[1];
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (part.length % 4)) % 4);
    const exp = JSON.parse(atob(b64)).exp;
    return typeof exp === "number" ? new Date(exp * 1000) : null;
  } catch {
    return null;
  }
}

/** Token pas vernieuwen als het binnen dit venster verloopt (zelfde als Garmins eigen client). */
export const TOKEN_REFRESH_WINDOW_MS = 60 * 60 * 1000;

/** Opslag voor het bearer-token tussen runs (in Vault, via de Edge Function). */
export interface TokenStore {
  get(): Promise<{ token: string; expiresAt: Date | null } | null>;
  save(token: string, expiresAt: Date): Promise<void>;
  clear(): Promise<void>;
}

export interface GarminActivitySummary {
  activityId: number;
  activityName?: string;
  startTimeGMT?: string;
  activityType?: { typeKey?: string };
  /** race, specialEvent, training, uncategorized, … (Garmins "soort evenement"). */
  eventType?: { typeKey?: string };
  favorite?: boolean;
  [k: string]: unknown;
}

export class GarminClient {
  token: string;
  private fetchFn: typeof fetch;
  constructor(token: string, fetchFn: typeof fetch = fetch) {
    this.token = token;
    this.fetchFn = fetchFn;
  }

  private async get(path: string, params?: Record<string, string | number>, accept = "application/json") {
    const url = new URL(BASE_URL + path);
    for (const [k, v] of Object.entries(params ?? {})) url.searchParams.set(k, String(v));
    const res = await this.fetchFn(url, {
      headers: { Authorization: `Bearer ${this.token}`, Accept: accept },
    });
    if (!res.ok) throw new GarminError("data", res.status, `GET ${path} -> ${res.status} ${await responseSnippet(res)}`);
    return res;
  }

  async searchActivities(opts: { start: number; limit: number; startDate?: string; endDate?: string }) {
    const params: Record<string, string | number> = { start: opts.start, limit: opts.limit };
    if (opts.startDate) params.startDate = opts.startDate;
    if (opts.endDate) params.endDate = opts.endDate;
    const res = await this.get("/activitylist-service/activities/search/activities", params);
    const text = await res.text();
    return (text ? JSON.parse(text) : []) as GarminActivitySummary[];
  }

  /** Origineel bestand (ZIP met meestal één .FIT). */
  async downloadActivityZip(activityId: number | string): Promise<Uint8Array> {
    const res = await this.get(
      `/download-service/files/activity/${activityId}`,
      undefined,
      "application/zip, application/x-zip-compressed, application/octet-stream",
    );
    return new Uint8Array(await res.arrayBuffer());
  }
}

/** Haal het .FIT-bestand uit Garmins ZIP (of geef het terug als het al FIT is). */
export function extractFit(zipOrFit: Uint8Array): Uint8Array {
  // FIT-header: bytes 8..11 = ".FIT"
  if (zipOrFit.length > 12 && String.fromCharCode(...zipOrFit.slice(8, 12)) === ".FIT") return zipOrFit;
  const files = unzipSync(zipOrFit);
  const name = Object.keys(files).find((n) => n.toLowerCase().endsWith(".fit"));
  if (!name) throw new Error("Geen .FIT-bestand in Garmin-download");
  return files[name];
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

export interface GarminCursor {
  /** Starttijd (ISO) van de nieuwste verwerkte activiteit. */
  lastStart?: string;
}

/**
 * Connector-implementatie. `isKnown` laat de opslaglaag zeggen welke
 * activiteiten al binnen zijn, zodat we die niet opnieuw downloaden.
 */
export interface GarminDeps {
  isKnown: (sourceIds: string[]) => Promise<Set<string>>;
  fetchFn?: typeof fetch;
  now?: () => Date;
  tokenStore?: TokenStore;
  retryDelayMs?: number;
}

/**
 * Client met een geldig token: bewaard token hergebruiken, alleen een nieuw aanvragen als het (bijna)
 * verlopen is, en één keer vernieuwen als Garmin een bewaard token onverwacht weigert.
 */
async function openSession(secret: string, deps: GarminDeps, now: Date) {
  const fresh = async () => {
    const t = await obtainBearerToken(secret, deps.fetchFn, { retryDelayMs: deps.retryDelayMs });
    const exp = tokenExpiry(t);
    if (exp) await deps.tokenStore?.save(t, exp);
    return t;
  };
  const cached = await deps.tokenStore?.get().catch(() => null);
  const usable = cached?.expiresAt && cached.expiresAt.getTime() - now.getTime() > TOKEN_REFRESH_WINDOW_MS;
  let fromCache = Boolean(usable);
  const client = new GarminClient(usable ? cached!.token : await fresh(), deps.fetchFn);
  return {
    client,
    async search(query: { start: number; limit: number; startDate?: string; endDate?: string }) {
      try {
        return await client.searchActivities(query);
      } catch (e) {
        if (!(fromCache && e instanceof GarminError && e.kind === "auth")) throw e;
        fromCache = false;
        await deps.tokenStore?.clear();
        client.token = await fresh();
        return await client.searchActivities(query);
      }
    },
  };
}

/**
 * Eén activiteit downloaden en omzetten. `keepRawFile: false` slaat het .FIT-bestand niet op (backfill).
 * Heeft Garmin geen (leesbaar) .FIT, bv. bij een handmatig ingevoerde activiteit of een oude GPX/TCX-upload,
 * dan bewaren we de samenvatting uit de lijst. Zo blokkeert één zo'n activiteit nooit de hele sync.
 */
async function downloadActivity(
  client: GarminClient,
  s: GarminActivitySummary,
  opts: { keepRawFile: boolean },
): Promise<NormalizedActivity> {
  let fit: Uint8Array;
  let parsed: ReturnType<typeof parseFit>;
  try {
    fit = extractFit(await client.downloadActivityZip(s.activityId));
    parsed = parseFit(fit);
  } catch (e) {
    // Rate limit, verlopen sleutel of storing: de hele run stoppen en later opnieuw. 404 = geen bestand.
    if (e instanceof GarminError && e.status !== 404) throw e;
    const fallback = summaryActivity(s);
    if (!fallback) throw e;
    console.warn(`garmin ${s.activityId}: geen bruikbaar .FIT (${e instanceof Error ? e.message : e}), alleen samenvatting`);
    return fallback;
  }
  return {
    ...parsed,
    ...summaryOverrides(s),
    sourceId: String(s.activityId),
    name: s.activityName ?? parsed.name,
    rawFile: opts.keepRawFile ? { format: "fit", data: fit } : undefined,
    extra: garminExtra(s),
  };
}

/** Starttijd uit Garmins samenvatting ("2026-12-14 07:00:00", UTC). */
export function summaryStart(s: GarminActivitySummary): Date | null {
  if (!s.startTimeGMT) return null;
  const d = new Date(s.startTimeGMT.replace(" ", "T") + (s.startTimeGMT.endsWith("Z") ? "" : "Z"));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Backfill: per batch zoveel activiteiten downloaden. Laag, om binnen Garmins limieten te blijven. */
export const BACKFILL_PER_RUN = 15;
/** Zover terug zoeken we maximaal (Garmin Connect bestaat sinds 2008). */
const BACKFILL_FLOOR = "2005-01-01";

export interface BackfillResult {
  activities: NormalizedActivity[];
  /** Nieuwe grens: alles vanaf hier is binnen. */
  before: Date;
  /** true = er is niets ouder meer bij Garmin. */
  done: boolean;
}

/**
 * Volledige geschiedenis in stukjes: zoek vanaf `before` terug in de tijd (nieuwste eerst), sla bekende
 * activiteiten over en download er maximaal BACKFILL_PER_RUN. Oude .FIT-bestanden bewaren we niet
 * (opslaglimiet); de tijdreeksen wel.
 */
export async function garminBackfill(
  secret: string,
  before: Date,
  deps: GarminDeps,
  perRun = BACKFILL_PER_RUN,
): Promise<BackfillResult> {
  const now = deps.now?.() ?? new Date();
  const session = await openSession(secret, deps, now);
  const todo: GarminActivitySummary[] = [];
  let oldest = before;
  let done = false;
  // Hooguit 10 lijstpagina's per batch, zodat een batch nooit veel verzoeken doet.
  for (let start = 0; todo.length < perRun && start < 10 * PAGE_SIZE; start += PAGE_SIZE) {
    // Einddatum is een dag (inclusief): activiteiten van die dag die al binnen zijn, slaan we over.
    const page = await session.search({ start, limit: PAGE_SIZE, startDate: BACKFILL_FLOOR, endDate: isoDate(before) });
    const known = await deps.isKnown(page.map((p) => String(p.activityId)));
    for (const s of page) {
      const t = summaryStart(s);
      if (t && t > before) continue; // nieuwer dan de grens: hoort bij de gewone sync
      if (!known.has(String(s.activityId))) todo.push(s);
      if (t && t < oldest) oldest = t;
      if (todo.length >= perRun) break;
    }
    if (page.length < PAGE_SIZE) {
      done = todo.length < perRun || page.indexOf(todo[todo.length - 1]) === page.length - 1;
      break;
    }
  }
  const activities: NormalizedActivity[] = [];
  for (const s of todo) activities.push(await downloadActivity(session.client, s, { keepRawFile: false }));
  return { activities, before: oldest, done };
}

export function garminConnector(deps: GarminDeps): Connector {
  return {
    providerId: "garmin",
    async fetchNew(secret, rawCursor): Promise<SyncResult> {
      const cursor = rawCursor as GarminCursor;
      const now = deps.now?.() ?? new Date();
      const since = cursor.lastStart
        ? new Date(new Date(cursor.lastStart).getTime() - 24 * 3600 * 1000) // dag overlap
        : new Date(now.getTime() - INITIAL_DAYS * 24 * 3600 * 1000);

      const session = await openSession(secret, deps, now);

      // Alle samenvattingen sinds `since` ophalen (nieuwste eerst).
      const summaries: GarminActivitySummary[] = [];
      for (let start = 0; ; start += PAGE_SIZE) {
        const page = await session.search({
          start,
          limit: PAGE_SIZE,
          startDate: isoDate(since),
          endDate: isoDate(new Date(now.getTime() + 24 * 3600 * 1000)),
        });
        summaries.push(...page);
        if (page.length < PAGE_SIZE) break;
      }

      const known = await deps.isKnown(summaries.map((s) => String(s.activityId)));
      // Oudste eerst verwerken, zodat de cursor netjes vooruit schuift.
      const todo = summaries
        .filter((s) => !known.has(String(s.activityId)))
        .sort((a, b) => String(a.startTimeGMT).localeCompare(String(b.startTimeGMT)))
        .slice(0, MAX_PER_RUN);

      const activities: NormalizedActivity[] = [];
      for (const s of todo) activities.push(await downloadActivity(session.client, s, { keepRawFile: true }));

      const newest = [...activities].map((a) => a.startTime.toISOString()).sort().pop();
      const remaining = summaries.filter((s) => !known.has(String(s.activityId))).length - todo.length;
      return {
        activities,
        nextCursor: {
          // Pas vooruit als alles verwerkt is; anders volgende run verder vanaf hetzelfde punt.
          lastStart: remaining > 0 ? cursor.lastStart : (newest ?? cursor.lastStart),
        },
      };
    },
  };
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** Activiteit uit alleen Garmins samenvatting (zonder tijdreeksen). null als er geen starttijd is. */
export function summaryActivity(s: GarminActivitySummary): NormalizedActivity | null {
  const startTime = summaryStart(s);
  if (!startTime) return null;
  // avg_cadence is bij lopen al stappen per minuut (zie parseFit), net als Garmins samenvatting.
  const cadence = num(s.averageRunningCadenceInStepsPerMinute) ?? num(s.averageBikingCadenceInRevPerMinute);
  return {
    sport: "other",
    ...summaryOverrides(s),
    sourceId: String(s.activityId),
    name: s.activityName,
    startTime,
    elapsedTimeS: num(s.elapsedDuration) ?? num(s.duration),
    movingTimeS: num(s.movingDuration) ?? num(s.duration),
    distanceM: num(s.distance),
    elevationGainM: num(s.elevationGain),
    elevationLossM: num(s.elevationLoss),
    avgSpeedMps: num(s.averageSpeed),
    maxSpeedMps: num(s.maxSpeed),
    avgHeartRate: num(s.averageHR),
    maxHeartRate: num(s.maxHR),
    avgCadence: cadence,
    avgPowerW: num(s.avgPower),
    normalizedPowerW: num(s.normPower),
    calories: num(s.calories),
    extra: { ...garminExtra(s), summaryOnly: true },
  };
}

/**
 * Extra velden uit Garmins samenvatting. eventType en favoriet zet de database om naar de labels
 * wedstrijd/evenement en favoriet (trigger activities_garmin_labels).
 */
export function garminExtra(s: GarminActivitySummary): Record<string, unknown> {
  const extra: Record<string, unknown> = { garminTypeKey: s.activityType?.typeKey };
  const event = s.eventType?.typeKey;
  if (event && event !== "uncategorized") extra.garminEventType = event;
  if (s.favorite === true) extra.garminFavorite = true;
  return extra;
}

/** Garmin's typeKey is specifieker dan de FIT-sport (bv. trail_running, gravel_cycling). */
function summaryOverrides(s: GarminActivitySummary): Partial<NormalizedActivity> {
  const key = s.activityType?.typeKey;
  if (!key) return {};
  if (key.includes("running")) return { sport: "run", subSport: key === "running" ? undefined : key };
  if (key.includes("cycling") || key.includes("biking") || key === "virtual_ride") {
    return { sport: "ride", subSport: key === "cycling" ? undefined : key };
  }
  if (key.includes("walking")) return { sport: "walk" };
  if (key.includes("hiking")) return { sport: "hike" };
  if (key.includes("swimming")) return { sport: "swim", subSport: key === "swimming" ? undefined : key };
  return {};
}
