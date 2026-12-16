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

export class GarminError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

export async function obtainBearerToken(apiKey: string, fetchFn = fetch): Promise<string> {
  const res = await fetchFn(BASE_URL + TOKEN_PATH, {
    method: "POST",
    headers: { Accept: "*/*", Authorization: `ApiKey ${apiKey.trim()}` },
  });
  if (!res.ok) {
    throw new GarminError(
      res.status === 401 || res.status === 403
        ? "Garmin weigert de sleutel (verlopen of ingetrokken?)"
        : `Garmin token-aanvraag mislukt (${res.status})`,
      res.status,
    );
  }
  return (await res.text()).trim();
}

export interface GarminActivitySummary {
  activityId: number;
  activityName?: string;
  startTimeGMT?: string;
  activityType?: { typeKey?: string };
  [k: string]: unknown;
}

export class GarminClient {
  private token: string;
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
    if (!res.ok) throw new GarminError(`Garmin ${path} gaf ${res.status}`, res.status);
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
export function garminConnector(deps: {
  isKnown: (sourceIds: string[]) => Promise<Set<string>>;
  fetchFn?: typeof fetch;
  now?: () => Date;
}): Connector {
  return {
    providerId: "garmin",
    async fetchNew(secret, rawCursor): Promise<SyncResult> {
      const cursor = rawCursor as GarminCursor;
      const now = deps.now?.() ?? new Date();
      const since = cursor.lastStart
        ? new Date(new Date(cursor.lastStart).getTime() - 24 * 3600 * 1000) // dag overlap
        : new Date(now.getTime() - INITIAL_DAYS * 24 * 3600 * 1000);

      const token = await obtainBearerToken(secret, deps.fetchFn);
      const client = new GarminClient(token, deps.fetchFn);

      // Alle samenvattingen sinds `since` ophalen (nieuwste eerst).
      const summaries: GarminActivitySummary[] = [];
      for (let start = 0; ; start += PAGE_SIZE) {
        const page = await client.searchActivities({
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
      for (const s of todo) {
        const fit = extractFit(await client.downloadActivityZip(s.activityId));
        const parsed = parseFit(fit);
        activities.push({
          ...parsed,
          ...summaryOverrides(s),
          sourceId: String(s.activityId),
          name: s.activityName ?? parsed.name,
          rawFile: { format: "fit", data: fit },
          extra: { garminTypeKey: s.activityType?.typeKey },
        });
      }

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
