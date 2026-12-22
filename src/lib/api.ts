// Datatoegang via Supabase. Neemt een client als parameter, zodat website en
// (later) de Expo-app dezelfde functies gebruiken.
import { FunctionRegion, type SupabaseClient } from "@supabase/supabase-js";
import type { Sport } from "./connectors/types";
import type { ManualPayload } from "./manual-activity";
import type { OAuthSource } from "./oauth-connect";

export interface ActivityListItem {
  id: string;
  name: string | null;
  sport: Sport;
  sub_sport: string | null;
  start_time: string;
  distance_m: number | null;
  moving_time_s: number | null;
  elapsed_time_s: number | null;
  elevation_gain_m: number | null;
  avg_heart_rate: number | null;
  provider_id: string;
  /** Kleine SVG-lijn van de route (database-trigger), null zonder GPS. */
  route_preview: RoutePreview | null;
  /** Labels (migratie activiteiten_bladeren). Optioneel: oudere queries halen ze niet op. */
  favorite?: boolean;
  event_type?: EventType | null;
  /** Zelfde rondje als andere activiteiten (id van de eerste in de groep). */
  route_group?: string | null;
  /** Opgeslagen route die deze activiteit volgt. */
  route_id?: string | null;
  /** Hoe vaak je dit rondje in totaal hebt gedaan (0 = niet herhaald). */
  repeat_count?: number;
}

export type EventType = "race" | "event";

export interface RoutePreview {
  /** SVG-pad in een vak van w bij h (max. 100). */
  d: string;
  w: number;
  h: number;
}

export interface ActivityDetail extends ActivityListItem {
  elevation_loss_m: number | null;
  avg_speed_mps: number | null;
  max_speed_mps: number | null;
  normalized_power_w: number | null;
  max_heart_rate: number | null;
  avg_cadence: number | null;
  avg_power_w: number | null;
  calories: number | null;
  raw_file_path: string | null;
  /** Notitie bij een handmatig toegevoegde activiteit (extra.note). */
  note?: string | null;
}

export interface Streams {
  time_s: number[] | null;
  lat: (number | null)[] | null;
  lng: (number | null)[] | null;
  altitude_m: (number | null)[] | null;
  distance_m: (number | null)[] | null;
  heart_rate: (number | null)[] | null;
  speed_mps: (number | null)[] | null;
  cadence: (number | null)[] | null;
  power_w: (number | null)[] | null;
  temperature_c: (number | null)[] | null;
}

export type BackfillStatus = "idle" | "running" | "done" | "paused";

export interface Connection {
  id: string;
  provider_id: string;
  status: "active" | "error" | "disabled";
  last_synced_at: string | null;
  last_error: string | null;
  /** Soort van de laatste fout (zie docs/help/garmin.md, polar.md en wahoo.md). */
  error_kind: "auth" | "rate_limit" | "garmin_down" | "source_down" | "other" | null;
  /** Aantal mislukte synchronisaties op rij. */
  error_count: number;
  /** Volledige geschiedenis importeren (zie docs/help/garmin.md). */
  backfill_status: BackfillStatus;
  /** Alles vanaf dit moment is binnen; de backfill zoekt ouder. */
  backfill_before: string | null;
  backfill_count: number;
  backfill_started_at: string | null;
  backfill_finished_at: string | null;
  created_at: string;
}

const LIST_COLS =
  "id, name, sport, sub_sport, start_time, distance_m, moving_time_s, elapsed_time_s, elevation_gain_m, avg_heart_rate, provider_id, route_preview";
const LABEL_COLS = "favorite, event_type, route_group, route_id";

export async function listActivities(db: SupabaseClient, opts: { limit?: number; sport?: Sport } = {}) {
  let q = db.from("activities").select(LIST_COLS).order("start_time", { ascending: false }).limit(opts.limit ?? 100);
  if (opts.sport) q = q.eq("sport", opts.sport);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as ActivityListItem[];
}

/**
 * Eén pagina van de gefilterde lijst (functie search_activities). `before`: ouder dan dit tijdstip,
 * nieuwste eerst. `after`: nieuwer dan dit tijdstip, ook nieuwste eerst teruggegeven.
 */
export async function searchActivities(
  db: SupabaseClient,
  filter: Record<string, string | number | boolean>,
  opts: { before?: string; after?: string; limit?: number } = {},
) {
  const { data, error } = await db.rpc("search_activities", {
    f: filter,
    p_before: opts.before ?? null,
    p_after: opts.after ?? null,
    p_limit: opts.limit ?? 30,
  });
  if (error) throw error;
  const rows = (data ?? []) as ActivityListItem[];
  return opts.after ? rows.reverse() : rows;
}

/** Aantal activiteiten en afstand per maand met hetzelfde filter (functie activity_months). */
export async function activityMonths(db: SupabaseClient, filter: Record<string, string | number | boolean>) {
  const { data, error } = await db.rpc("activity_months", { f: filter });
  if (error) throw error;
  return (data ?? []) as { month: string; activities: number; distance_m: number }[];
}

/** Favoriet en wedstrijd/evenement zelf zetten. */
export async function setActivityLabels(
  db: SupabaseClient,
  id: string,
  labels: { favorite?: boolean; event_type?: EventType | null },
) {
  const { error } = await db.from("activities").update(labels).eq("id", id);
  if (error) throw error;
}

/**
 * Verwijdert een activiteit voorgoed. De database onthoudt de bron-id (excluded_activities),
 * zodat de sync hem nooit opnieuw importeert. Het originele bestand gaat ook weg.
 */
export async function deleteActivity(db: SupabaseClient, id: string) {
  const { data: rawPath, error } = await db.rpc("delete_activity", { p_id: id });
  if (error) throw error;
  // Opruimen van het .FIT-bestand mag mislukken: de activiteit zelf is al weg.
  if (typeof rawPath === "string" && rawPath) await db.storage.from("activity-files").remove([rawPath]).catch(() => {});
}

/** Hoe vaak je een rondje (route_group) hebt gedaan. */
export async function courseCount(db: SupabaseClient, group: string) {
  const { count, error } = await db.from("activities").select("id", { count: "exact", head: true }).eq("route_group", group);
  if (error) throw error;
  return count ?? 0;
}

export async function getActivity(db: SupabaseClient, id: string) {
  const { data, error } = await db
    .from("activities")
    .select(
      `${LIST_COLS}, ${LABEL_COLS}, elevation_loss_m, avg_speed_mps, max_speed_mps, normalized_power_w, max_heart_rate, avg_cadence, avg_power_w, calories, raw_file_path, note:extra->>note`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data as ActivityDetail | null;
}

/** Handmatig een activiteit toevoegen (create_manual_activity). Geeft het id terug. */
export async function createManualActivity(db: SupabaseClient, payload: ManualPayload) {
  const { data, error } = await db.rpc("create_manual_activity", { p: payload });
  if (error) throw error;
  return data as string;
}

export async function getStreams(db: SupabaseClient, activityId: string) {
  const { data, error } = await db
    .from("activity_streams")
    .select("time_s, lat, lng, altitude_m, distance_m, heart_rate, speed_mps, cadence, power_w, temperature_c")
    .eq("activity_id", activityId)
    .maybeSingle();
  if (error) throw error;
  return data as Streams | null;
}

/** Hoogste hartslag uit al je activiteiten (schatting van je max. hartslag als die niet is ingesteld). */
export async function highestHeartRate(db: SupabaseClient) {
  const { data, error } = await db
    .from("activities")
    .select("max_heart_rate")
    .not("max_heart_rate", "is", null)
    .order("max_heart_rate", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data?.max_heart_rate as number | undefined) ?? null;
}

export async function getConnections(db: SupabaseClient) {
  const { data, error } = await db
    .from("connections")
    .select(
      "id, provider_id, status, last_synced_at, last_error, error_kind, error_count, created_at, backfill_status, backfill_before, backfill_count, backfill_started_at, backfill_finished_at",
    );
  if (error) throw error;
  return (data ?? []) as Connection[];
}

export async function saveProviderKey(db: SupabaseClient, provider: string, key: string) {
  const { error } = await db.rpc("save_provider_key", { p_provider: provider, p_key: key });
  if (error) throw error;
}

export async function deleteConnection(db: SupabaseClient, id: string) {
  const { error } = await db.from("connections").delete().eq("id", id);
  if (error) throw error;
}

/**
 * Start direct een Garmin-synchronisatie voor de ingelogde gebruiker.
 * Draait in us-east-1: vanaf Europese regio's geeft Garmins token-endpoint een 500 (zie docs/help/garmin.md).
 */
export async function syncGarminNow(db: SupabaseClient) {
  const { data, error } = await db.functions.invoke("garmin-sync", {
    body: { mode: "manual" },
    region: FunctionRegion.UsEast1,
  });
  if (error) throw error;
  return data as { results: { added?: number; error?: string }[]; message?: string };
}

export interface SyncResults {
  results: { added?: number; error?: string }[];
  message?: string;
}

type OAuthSourceId = OAuthSource["id"];

async function invokeSource<T>(db: SupabaseClient, source: OAuthSourceId, body: Record<string, string | boolean>) {
  const { data, error } = await db.functions.invoke(`${source}-sync`, { body });
  if (error) throw error;
  return data as T;
}

/** Nu ophalen bij alle gekoppelde bronnen. Eén bron die niet bereikbaar is, houdt de andere niet tegen. */
export async function syncNow(db: SupabaseClient): Promise<SyncResults> {
  const run: Record<string, () => Promise<SyncResults>> = {
    garmin: () => syncGarminNow(db),
    polar: () => invokeSource<SyncResults>(db, "polar", { mode: "manual" }),
    wahoo: () => invokeSource<SyncResults>(db, "wahoo", { mode: "manual" }),
  };
  const sources = (await getConnections(db)).map((c) => c.provider_id).filter((id) => id in run);
  if (!sources.length) return { results: [], message: "Nog geen bron gekoppeld" };
  const settled = await Promise.allSettled(sources.map((id) => run[id]()));
  return {
    results: settled.flatMap((s) =>
      s.status === "fulfilled"
        ? s.value.results
        : [{ error: s.reason instanceof Error ? s.reason.message : String(s.reason) }],
    ),
  };
}

/** Bronnen die je nu kunt koppelen (`providers.enabled`). */
export async function getEnabledProviders(db: SupabaseClient): Promise<string[]> {
  const { data, error } = await db.from("providers").select("id").eq("enabled", true);
  if (error) throw error;
  return (data ?? []).map((p) => p.id as string);
}

/** Begin met koppelen: geeft het adres waar je de bron toestemming geeft. */
export async function startOAuthConnect(db: SupabaseClient, source: OAuthSourceId) {
  const r = await invokeSource<{ url?: string; error?: string }>(db, source, { mode: "start" });
  if (!r.url) throw new Error(r.error ?? "mislukt");
  return r.url;
}

/** Rond het koppelen af met de code en state die de bron meestuurt. Geeft een foutcode, of null als het gelukt is. */
export async function finishOAuthConnect(
  db: SupabaseClient,
  source: OAuthSourceId,
  code: string,
  state: string,
): Promise<string | null> {
  const r = await invokeSource<{ ok?: boolean; error?: string }>(db, source, { mode: "finish", code, state });
  return r.ok ? null : (r.error ?? "mislukt");
}

/** Verwijder de koppeling, ook bij de bron zelf. Met `wipe` ook alle activiteiten van die bron (alleen als canWipe). */
export async function disconnectOAuth(db: SupabaseClient, source: OAuthSourceId, wipe = false) {
  const r = await invokeSource<{ ok?: boolean; error?: string }>(db, source, { mode: "disconnect", wipe });
  if (!r.ok) throw new Error(r.error ?? "mislukt");
}

/**
 * Start (of herstart) het importeren van de volledige Garmin-geschiedenis. Zonder userId voor jezelf;
 * een admin kan het voor een ander starten. Daarna gaat het vanzelf verder in batches (cron, elke 10 min).
 */
export async function requestGarminBackfill(db: SupabaseClient, userId?: string) {
  const { error } = await db.rpc("request_garmin_backfill", userId ? { p_user: userId } : {});
  if (error) throw error;
}

/** Eerste batch van je eigen backfill meteen draaien (in plaats van wachten op de cron). */
export async function runGarminBackfillNow(db: SupabaseClient) {
  const { data, error } = await db.functions.invoke("garmin-sync", {
    body: { mode: "backfill" },
    region: FunctionRegion.UsEast1,
  });
  if (error) throw error;
  return data as { results: { added?: number; done?: boolean; error?: string }[] };
}

/** Tijdelijke downloadlink voor het originele .FIT-bestand. */
export async function rawFileUrl(db: SupabaseClient, path: string) {
  const { data, error } = await db.storage.from("activity-files").createSignedUrl(path, 300, { download: true });
  if (error) throw error;
  return data.signedUrl;
}

// ---------- Routes ----------

export interface RouteItem {
  id: string;
  name: string;
  description: string | null;
  sport: "run" | "ride" | "walk" | "hike" | "other";
  source: "activity" | "planner" | "generated" | "gpx";
  activity_id: string | null;
  distance_m: number | null;
  elevation_gain_m: number | null;
  elevation_loss_m: number | null;
  created_at: string;
}

export interface RouteDetail extends RouteItem {
  elevation_m: (number | null)[] | null;
  /** Gegevens van de routebouwer (punten, stukken, ondergrond), zie route-editor.ts. */
  waypoints: unknown;
  geojson: { type: "LineString"; coordinates: [number, number][] };
}

const ROUTE_COLS = "id, name, description, sport, source, activity_id, distance_m, elevation_gain_m, elevation_loss_m, created_at";

export async function listRoutes(db: SupabaseClient) {
  const { data, error } = await db.from("routes").select(ROUTE_COLS).order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as RouteItem[];
}

export async function getRoute(db: SupabaseClient, id: string) {
  const { data, error } = await db
    .from("routes_geojson")
    .select(`${ROUTE_COLS}, elevation_m, waypoints, geojson`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data as RouteDetail | null;
}

export async function routesForActivity(db: SupabaseClient, activityId: string) {
  const { data, error } = await db.from("routes").select("id, name").eq("activity_id", activityId);
  if (error) throw error;
  return (data ?? []) as { id: string; name: string }[];
}

/** Sla de gereden lijn van een activiteit op als route. Geeft het route-id terug. */
export async function createRouteFromActivity(db: SupabaseClient, activityId: string, name?: string) {
  const { data, error } = await db.rpc("create_route_from_activity", { p_activity: activityId, p_name: name ?? null });
  if (error) throw error;
  return data as string;
}

export async function renameRoute(db: SupabaseClient, id: string, name: string) {
  const { error } = await db.from("routes").update({ name }).eq("id", id);
  if (error) throw error;
}

export async function deleteRoute(db: SupabaseClient, id: string) {
  const { error } = await db.from("routes").delete().eq("id", id);
  if (error) throw error;
}
