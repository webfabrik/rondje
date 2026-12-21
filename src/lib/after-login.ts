import type { SupabaseClient } from "@supabase/supabase-js";
import { getConnections } from "./api";
import { getMyProfile } from "./profile-api";
import { needsSetup } from "./account-setup";

/** Waar iemand na het inloggen heen gaat: de eerste keer naar /welkom, daarna naar `next`. */
export async function afterLogin(db: SupabaseClient, next: string): Promise<string> {
  try {
    const [{ data }, profile, connections] = await Promise.all([db.auth.getUser(), getMyProfile(db), getConnections(db)]);
    const nieuw = needsSetup({
      metadata: data.user?.user_metadata,
      displayName: profile?.display_name,
      connections: connections.length,
    });
    if (nieuw) return "/welkom";
  } catch {
    // Inloggen is gelukt; laat een haperende database dat niet alsnog tegenhouden.
  }
  // Oude links wijzen naar /welkom; wie al klaar is hoeft daar niet meer langs.
  return next === "/welkom" ? "/" : next;
}
