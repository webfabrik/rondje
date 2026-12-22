/** Eenmalige `state` voor het koppelen via OAuth2, gebonden aan de gebruiker die begon (tabel oauth_states). */
import type { SupabaseClient } from "@supabase/supabase-js";

const STATE_VALID_MIN = 15;

export async function createOAuthState(db: SupabaseClient, userId: string, provider: string): Promise<string> {
  const state = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
  // Oude pogingen van deze gebruiker opruimen: alleen de laatste telt.
  await db.from("oauth_states").delete().eq("user_id", userId).eq("provider_id", provider);
  const { error } = await db.from("oauth_states").insert({
    state,
    user_id: userId,
    provider_id: provider,
    expires_at: new Date(Date.now() + STATE_VALID_MIN * 60_000).toISOString(),
  });
  if (error) throw error;
  return state;
}

/** Verbruik de state. Hij moet van déze gebruiker zijn: zo kan niemand jouw account aan het zijne hangen, of andersom. */
export async function consumeOAuthState(
  db: SupabaseClient,
  userId: string,
  provider: string,
  state: string,
): Promise<boolean> {
  const { data, error } = await db
    .from("oauth_states")
    .delete()
    .eq("state", state)
    .eq("user_id", userId)
    .eq("provider_id", provider)
    .gt("expires_at", new Date().toISOString())
    .select("state");
  if (error) throw error;
  return Boolean(data?.length);
}
