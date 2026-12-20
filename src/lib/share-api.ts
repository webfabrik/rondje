// Deellinks voor activiteiten. Neemt een Supabase-client als parameter (ook bruikbaar in de app).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ActivityDetail, Streams } from "./api";
import type { Units } from "./format";
import type { ShareField } from "./share";

export interface ActivityShare {
  token: string;
  activity_id: string;
  created_at: string;
}

/** Bestaande deellink van een eigen activiteit (null als die niet gedeeld is). */
export async function getShareForActivity(db: SupabaseClient, activityId: string) {
  const { data, error } = await db
    .from("activity_shares")
    .select("token, activity_id, created_at")
    .eq("activity_id", activityId)
    .maybeSingle();
  if (error) throw error;
  return data as ActivityShare | null;
}

/** Maakt een deellink (of geeft de bestaande terug). */
export async function createShare(db: SupabaseClient, activityId: string) {
  const existing = await getShareForActivity(db, activityId);
  if (existing) return existing;
  const { data, error } = await db
    .from("activity_shares")
    .insert({ activity_id: activityId })
    .select("token, activity_id, created_at")
    .single();
  if (error) throw error;
  return data as ActivityShare;
}

/** Trekt een deellink in: de link werkt daarna niet meer. Opnieuw delen geeft een nieuwe link. */
export async function deleteShare(db: SupabaseClient, token: string) {
  const { error } = await db.from("activity_shares").delete().eq("token", token);
  if (error) throw error;
}

export interface MyShare extends ActivityShare {
  activity: { name: string | null; sport: string; start_time: string } | null;
}

/** Al je gedeelde activiteiten, nieuwste eerst. */
export async function listMyShares(db: SupabaseClient) {
  const { data, error } = await db
    .from("activity_shares")
    .select("token, activity_id, created_at, activity:activities(name, sport, start_time)")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as MyShare[];
}

/** Wat een deellink laat zien; alles wat de eigenaar niet deelt is al door de database weggelaten. */
export interface SharedActivity {
  token: string;
  owner_name: string | null;
  units: Units;
  fields: ShareField[];
  hide_ends: boolean;
  max_heart_rate: number | null;
  hr_zones: number[] | null;
  activity: Omit<ActivityDetail, "id" | "route_preview" | "raw_file_path">;
  streams: Streams | null;
}

/** Openbaar: werkt ook zonder ingelogde gebruiker. null = link bestaat niet (meer). */
export async function getSharedActivity(db: SupabaseClient, token: string) {
  const { data, error } = await db.rpc("get_shared_activity", { p_token: token });
  if (error) throw error;
  return (data ?? null) as SharedActivity | null;
}

/** De gedeelde activiteit in de vorm die de weergave-code (activity-view) verwacht. */
export function sharedAsDetail(s: SharedActivity): ActivityDetail {
  return { ...s.activity, id: s.token, route_preview: null, raw_file_path: null };
}
