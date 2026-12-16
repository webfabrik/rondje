// Datatoegang via Supabase. Neemt een client als parameter, zodat website en
// (later) de Expo-app dezelfde functies gebruiken.
import type { SupabaseClient } from "@supabase/supabase-js";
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
}

export interface ActivityDetail extends ActivityListItem {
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
}

export interface Connection {
  id: string;
  provider_id: string;
  status: "active" | "error" | "disabled";
  last_synced_at: string | null;
  last_error: string | null;
  created_at: string;
}

const LIST_COLS =
  "id, name, sport, sub_sport, start_time, distance_m, moving_time_s, elapsed_time_s, elevation_gain_m, avg_heart_rate, provider_id";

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
    .select(`${LIST_COLS}, max_heart_rate, avg_cadence, avg_power_w, calories, raw_file_path`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data as ActivityDetail | null;
}

export async function getStreams(db: SupabaseClient, activityId: string) {
  const { data, error } = await db
    .from("activity_streams")
    .select("time_s, lat, lng, altitude_m, distance_m, heart_rate, speed_mps")
    .eq("activity_id", activityId)
    .maybeSingle();
  if (error) throw error;
  return data as Streams | null;
}

export async function getConnections(db: SupabaseClient) {
  const { data, error } = await db
    .from("connections")
    .select("id, provider_id, status, last_synced_at, last_error, created_at");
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

/** Start direct een Garmin-synchronisatie voor de ingelogde gebruiker. */
export async function syncGarminNow(db: SupabaseClient) {
  const { data, error } = await db.functions.invoke("garmin-sync", { body: { mode: "manual" } });
  if (error) throw error;
  return data as { results: { added?: number; error?: string }[]; message?: string };
}

/** Tijdelijke downloadlink voor het originele .FIT-bestand. */
export async function rawFileUrl(db: SupabaseClient, path: string) {
  const { data, error } = await db.storage.from("activity-files").createSignedUrl(path, 300, { download: true });
  if (error) throw error;
  return data.signedUrl;
}
