// Profiel, instellingen en beheer. Neemt een Supabase-client als parameter (ook bruikbaar in de app).
import type { SupabaseClient } from "@supabase/supabase-js";

export type Role = "admin" | "member";
export type Units = "metric" | "imperial";

export interface Profile {
  id: string;
  email: string;
  display_name: string | null;
  role: Role;
  units: Units;
  max_heart_rate: number | null;
  resting_heart_rate: number | null;
  hr_zones: number[] | null;
  /** Wat een deellink toont (zie src/lib/share.ts); null = alles. */
  share_fields: string[] | null;
  /** Op deellinks start en finish (200 m) verbergen. */
  share_hide_ends: boolean;
  created_at: string;
}

const PROFILE_COLS = "id, email, display_name, role, units, max_heart_rate, resting_heart_rate, hr_zones, share_fields, share_hide_ends, created_at";

/** Profiel van de ingelogde gebruiker (null als niet ingelogd). */
export async function getMyProfile(db: SupabaseClient) {
  const { data: claims } = await db.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return null;
  const { data, error } = await db.from("profiles").select(PROFILE_COLS).eq("id", uid).maybeSingle();
  if (error) throw error;
  return data as Profile | null;
}

export type ProfileUpdate = Partial<
  Pick<Profile, "display_name" | "units" | "max_heart_rate" | "resting_heart_rate" | "hr_zones" | "share_fields" | "share_hide_ends">
>;

export async function updateMyProfile(db: SupabaseClient, id: string, patch: ProfileUpdate) {
  const { error } = await db.from("profiles").update(patch).eq("id", id);
  if (error) throw error;
}

export function displayName(p: Pick<Profile, "display_name" | "email"> | null | undefined) {
  if (!p) return "";
  return p.display_name?.trim() || p.email.split("@")[0];
}

// ---------- Beheer (alleen admins; de database controleert dat) ----------

export interface AdminUser {
  id: string;
  email: string;
  display_name: string | null;
  role: Role;
  created_at: string;
  last_sign_in_at: string | null;
  banned_until: string | null;
  activity_count: number;
  last_activity_at: string | null;
  garmin_status: "active" | "error" | "disabled" | null;
  garmin_last_synced_at: string | null;
  garmin_last_error: string | null;
}

export async function adminListUsers(db: SupabaseClient) {
  const { data, error } = await db.rpc("admin_list_users");
  if (error) throw error;
  return (data ?? []) as AdminUser[];
}

export interface AdminBackfill {
  user_id: string;
  first_activity_at: string | null;
  backfill_status: "idle" | "running" | "done" | "paused";
  backfill_before: string | null;
  backfill_count: number;
}

/** Backfill-voortgang per gebruiker (alleen admins). Leeg als de functie (nog) niet bestaat. */
export async function adminGarminBackfill(db: SupabaseClient) {
  const { data, error } = await db.rpc("admin_garmin_backfill");
  if (error) return [] as AdminBackfill[];
  return (Array.isArray(data) ? data : []) as AdminBackfill[];
}

export async function adminSetRole(db: SupabaseClient, userId: string, role: Role) {
  const { error } = await db.rpc("admin_set_role", { p_user: userId, p_role: role });
  if (error) throw error;
}

export type AdminAction =
  | { action: "invite"; email: string; role: Role; redirectTo: string }
  | { action: "login_link"; userId: string; redirectTo: string }
  | { action: "set_password"; userId: string; password: string }
  | { action: "block"; userId: string; blocked: boolean }
  | { action: "delete"; userId: string };

/** Acties die de service role nodig hebben lopen via de Edge Function admin-users. */
export async function adminAction(db: SupabaseClient, body: AdminAction) {
  const { data, error } = await db.functions.invoke("admin-users", { body });
  if (error) {
    // Foutmelding van de functie zelf tonen als die er is.
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === "function") {
      const j = await ctx.json().catch(() => null);
      if (j?.error) throw new Error(j.error);
    }
    throw error;
  }
  return data as { ok: true; link?: string };
}
