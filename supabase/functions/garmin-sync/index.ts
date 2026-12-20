/**
 * garmin-sync: haalt nieuwe Garmin-activiteiten op en slaat ze op.
 * - Elke 10 minuten via pg_cron (header x-cron-secret): alle actieve Garmin-koppelingen.
 * - Handmatig vanaf de website/app (Authorization: Bearer <gebruikers-JWT>): alleen eigen koppeling.
 * - Body {"mode":"backfill"}: volgende batch van de volledige geschiedenis (cron elke 10 min, of de knop).
 * Alle aanroepen sturen `x-region: us-east-1`: vanaf Europese regio's geeft Garmins token-endpoint een 500.
 */
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { garminBackfill, garminConnector, GarminError, type TokenStore } from "../_shared/garmin.ts";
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
  backfill_before: string | null;
  backfill_count: number | null;
}

/** Tempo van de backfill: rustig, om binnen Garmins limieten te blijven. */
const BACKFILL_PAUSE_MIN = 9;
const BACKFILL_PAUSE_AFTER_RATE_LIMIT_MIN = 60;
const BACKFILL_PAUSE_AFTER_ERROR_MIN = 30;
const minutesFromNow = (m: number) => new Date(Date.now() + m * 60_000).toISOString();

/** Eén backfill-batch: oudere activiteiten ophalen en de voortgang bijwerken. */
async function backfillConnection(db: SupabaseClient, conn: ConnectionRow) {
  const { data: run } = await db.from("sync_runs").insert({ connection_id: conn.id }).select("id").single();
  try {
    const { data: secret, error: se } = await db.rpc("get_connection_secret", { p_connection: conn.id });
    if (se) throw se;
    if (!secret) throw new Error("Geen sleutel opgeslagen");
    const before = conn.backfill_before ? new Date(conn.backfill_before) : new Date();
    const result = await garminBackfill(secret as string, before, {
      isKnown: (ids) => knownSourceIds(db, conn.user_id, "garmin", ids),
      tokenStore: vaultTokenStore(db, conn.id),
    });
    for (const a of result.activities) {
      await saveActivity(db, { userId: conn.user_id, connectionId: conn.id, providerId: "garmin" }, a);
    }
    await db
      .from("connections")
      .update({
        backfill_before: result.before.toISOString(),
        backfill_count: (conn.backfill_count ?? 0) + result.activities.length,
        backfill_status: result.done ? "done" : "running",
        backfill_finished_at: result.done ? new Date().toISOString() : null,
        backfill_next_at: minutesFromNow(BACKFILL_PAUSE_MIN),
      })
      .eq("id", conn.id);
    await db
      .from("sync_runs")
      .update({ finished_at: new Date().toISOString(), status: "ok", activities_added: result.activities.length })
      .eq("id", run?.id);
    return { connection: conn.id, backfill: true, added: result.activities.length, done: result.done };
  } catch (e) {
    const garmin = e instanceof GarminError ? e : null;
    const kind = garmin?.kind ?? "other";
    const detail = garmin?.detail ?? (e instanceof Error ? e.message : String(e));
    console.error(`garmin-backfill ${conn.id}: ${kind} ${detail}`);
    await db
      .from("connections")
      .update(
        kind === "auth"
          ? { backfill_status: "paused" }
          : {
              backfill_next_at: minutesFromNow(
                kind === "rate_limit" ? BACKFILL_PAUSE_AFTER_RATE_LIMIT_MIN : BACKFILL_PAUSE_AFTER_ERROR_MIN,
              ),
            },
      )
      .eq("id", conn.id);
    await db
      .from("sync_runs")
      .update({ finished_at: new Date().toISOString(), status: "error", error: `Volledige geschiedenis: ${garmin?.message ?? "fout"} [${detail}]` })
      .eq("id", run?.id);
    return { connection: conn.id, backfill: true, error: garmin?.message ?? "Er ging iets mis bij het importeren." };
  }
}

/** Bearer-token per koppeling in Vault, zodat we niet bij elke run een nieuw token aanvragen. */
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
    const msg = garmin?.message ?? "Er ging iets mis bij het verwerken van je Garmin-activiteiten. We proberen het automatisch opnieuw.";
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

  const mode = ((await req.json().catch(() => ({}))) as { mode?: string }).mode;
  const cols = "id, user_id, sync_cursor, error_count, backfill_before, backfill_count";

  if (mode === "backfill") {
    let bq = db
      .from("connections")
      .select(cols)
      .eq("provider_id", "garmin")
      .eq("backfill_status", "running")
      .eq("status", "active")
      .not("secret_id", "is", null);
    // Cron: alleen wie aan de beurt is. Knop: eigen koppeling meteen.
    bq = userId ? bq.eq("user_id", userId) : bq.or(`backfill_next_at.is.null,backfill_next_at.lte.${new Date().toISOString()}`);
    const { data: due, error: be } = await bq;
    if (be) return json({ error: be.message }, 500);
    const results = [];
    for (const c of (due ?? []) as ConnectionRow[]) results.push(await backfillConnection(db, c));
    return json({ results });
  }

  let q = db
    .from("connections")
    .select(cols)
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
