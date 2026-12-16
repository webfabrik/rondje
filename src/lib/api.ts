// Datatoegang via Supabase. Neemt een client als parameter, zodat website en
// (later) de Expo-app dezelfde functies gebruiken.
import { FunctionRegion, type SupabaseClient } from "@supabase/supabase-js";
import type { Sport } from "./connectors/types";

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
}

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
  /** Soort van de laatste fout (zie docs/help/garmin.md). */
  error_kind: "auth" | "rate_limit" | "garmin_down" | "other" | null;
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

export async function listActivities(db: SupabaseClient, opts: { limit?: number; sport?: Sport } = {}) {
  let q = db.from("activities").select(LIST_COLS).order("start_time", { ascending: false }).limit(opts.limit ?? 100);
  if (opts.sport) q = q.eq("sport", opts.sport);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as ActivityListItem[];
}

export async function getActivity(db: SupabaseClient, id: string) {
  const { data, error } = await db
    .from("activities")
    .select(
      `${LIST_COLS}, elevation_loss_m, avg_speed_mps, max_speed_mps, normalized_power_w, max_heart_rate, avg_cadence, avg_power_w, calories, raw_file_path`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data as ActivityDetail | null;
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
