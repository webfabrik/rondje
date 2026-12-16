/**
 * garmin-sync: haalt nieuwe Garmin-activiteiten op en slaat ze op.
 * - Elk uur via pg_cron (header x-cron-secret): alle actieve Garmin-koppelingen.
 * - Handmatig vanaf de website/app (Authorization: Bearer <gebruikers-JWT>): alleen eigen koppeling.
 * Beide aanroepen sturen `x-region: us-east-1`: vanaf Europese regio's geeft Garmins token-endpoint een 500.
 */
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { garminConnector, GarminError, type TokenStore } from "../_shared/garmin.ts";
import { knownSourceIds, saveActivity } from "../_shared/store.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-region",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

interface ConnectionRow {
  id: string;
  user_id: string;
  sync_cursor: Record<string, unknown>;
  error_count: number | null;
}

/** Bearer-token per koppeling in Vault, zodat we niet elk uur een nieuw token aanvragen. */
function vaultTokenStore(db: SupabaseClient, connectionId: string): TokenStore {
  return {
    async get() {
      const { data, error } = await db.rpc("get_connection_token", { p_connection: connectionId });
      if (error) throw error;
      const row = (data as { token: string; expires_at: string | null }[] | null)?.[0];
      return row ? { token: row.token, expiresAt: row.expires_at ? new Date(row.expires_at) : null } : null;
    },
    async save(token, expiresAt) {
      const { error } = await db.rpc("save_connection_token", {
        p_connection: connectionId,
        p_token: token,
        p_expires_at: expiresAt.toISOString(),
      });
      if (error) console.error("token opslaan mislukt", error.message);
    },
    async clear() {
      await db.rpc("save_connection_token", { p_connection: connectionId, p_token: null, p_expires_at: null });
    },
  };
}

async function syncConnection(db: SupabaseClient, conn: ConnectionRow) {
  const { data: run } = await db
    .from("sync_runs")
    .insert({ connection_id: conn.id })
    .select("id")
    .single();
  try {
    const { data: secret, error: se } = await db.rpc("get_connection_secret", { p_connection: conn.id });
    if (se) throw se;
    if (!secret) throw new Error("Geen sleutel opgeslagen");

    const connector = garminConnector({
      isKnown: (ids) => knownSourceIds(db, conn.user_id, "garmin", ids),
      tokenStore: vaultTokenStore(db, conn.id),
    });
    const result = await connector.fetchNew(secret as string, conn.sync_cursor ?? {});
    for (const a of result.activities) {
      await saveActivity(db, { userId: conn.user_id, connectionId: conn.id, providerId: "garmin" }, a);
    }
    await db
      .from("connections")
      .update({
        sync_cursor: result.nextCursor,
        last_synced_at: new Date().toISOString(),
        status: "active",
        last_error: null,
        error_kind: null,
        error_count: 0,
      })
      .eq("id", conn.id);
    await db
      .from("sync_runs")
      .update({ finished_at: new Date().toISOString(), status: "ok", activities_added: result.activities.length })
      .eq("id", run?.id);
    return { connection: conn.id, added: result.activities.length };
  } catch (e) {
    const garmin = e instanceof GarminError ? e : null;
    // Gebruiker ziet een begrijpelijke melding; het technische detail gaat naar de logs en sync_runs.
    const msg = garmin?.message ?? "Er ging iets mis bij het verwerken van je Garmin-activiteiten. We proberen het elk uur opnieuw.";
    const detail = garmin?.detail ?? (e instanceof Error ? e.message : String(e));
    const kind = garmin?.kind ?? "other";
    console.error(`garmin-sync ${conn.id}: ${kind} ${detail}`);
    if (kind === "auth") await db.rpc("save_connection_token", { p_connection: conn.id, p_token: null, p_expires_at: null });
    await db
      .from("connections")
      .update({
        last_error: msg,
        error_kind: kind,
        error_count: (conn.error_count ?? 0) + 1,
        // Alleen bij een geweigerde sleutel stoppen we met automatisch proberen.
        status: kind === "auth" ? "error" : "active",
      })
      .eq("id", conn.id);
    await db
      .from("sync_runs")
      .update({ finished_at: new Date().toISOString(), status: "error", error: `${msg} [${detail}]` })
      .eq("id", run?.id);
    return { connection: conn.id, error: msg };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "alleen POST" }, 405);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  const cronSecret = req.headers.get("x-cron-secret");
  let userId: string | null = null;
  if (cronSecret) {
    const { data: ok } = await db.rpc("check_cron_secret", { p_secret: cronSecret });
    if (!ok) return json({ error: "ongeldig" }, 401);
  } else {
    const jwt = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!jwt) return json({ error: "niet ingelogd" }, 401);
    const { data, error } = await db.auth.getUser(jwt);
    if (error || !data.user) return json({ error: "niet ingelogd" }, 401);
    userId = data.user.id;
  }

  let q = db
    .from("connections")
    .select("id, user_id, sync_cursor, error_count")
    .eq("provider_id", "garmin")
    .not("secret_id", "is", null);
  q = userId ? q.eq("user_id", userId) : q.eq("status", "active");
  const { data: conns, error } = await q;
  if (error) return json({ error: error.message }, 500);
  if (!conns?.length) return json({ results: [], message: "Geen Garmin-koppeling gevonden" });

  const results = [];
  for (const c of conns as ConnectionRow[]) results.push(await syncConnection(db, c));
  return json({ results });
});
