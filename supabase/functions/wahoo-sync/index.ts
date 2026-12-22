/**
 * wahoo-sync: Wahoo koppelen, ontkoppelen en ritten ophalen. Doet zijn eigen authenticatie.
 * - POST …/wahoo-sync/webhook: melding van Wahoo dat er een rit is (geheim in de inhoud).
 * - Elke 15 minuten via pg_cron (header x-cron-secret): geschiedenis afmaken en, elke 6 uur, een vangnet.
 * - Met een gebruikers-JWT, alleen voor jezelf, `mode` in de body:
 *   manual (nu ophalen) · start (adres bij Wahoo) · finish (code inwisselen) · disconnect (`wipe`: ook ritten wissen)
 * Secrets: WAHOO_CLIENT_ID, WAHOO_CLIENT_SECRET, WAHOO_WEBHOOK_TOKEN en eventueel WAHOO_REDIRECT_URI.
 */
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { consumeOAuthState, createOAuthState } from "../_shared/oauth-state.ts";
import { deleteActivitiesFrom, existsFromOtherSource, knownSourceIds, saveActivity } from "../_shared/store.ts";
import {
  exchangeWahooCode,
  importWahooWorkout,
  readWahooWebhook,
  revokeWahoo,
  syncWahoo,
  wahooAccessToken,
  wahooAuthorizeUrl,
  type WahooCredentials,
  type WahooCursor,
  wahooDue,
  WahooError,
  type WahooSaveDeps,
  type WahooTokens,
  type WahooTokenStore,
  wahooUserId,
} from "../_shared/wahoo.ts";

const PROVIDER = "wahoo";
const DEFAULT_REDIRECT_URI = "https://rondje.webfabrik.nl/koppelen/wahoo";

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
  error_count: number | null;
  sync_cursor: WahooCursor | null;
  last_synced_at: string | null;
}
const CONNECTION_COLS = "id, user_id, error_count, sync_cursor, last_synced_at";

function credentials(): WahooCredentials | null {
  const clientId = Deno.env.get("WAHOO_CLIENT_ID");
  const clientSecret = Deno.env.get("WAHOO_CLIENT_SECRET");
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret, redirectUri: Deno.env.get("WAHOO_REDIRECT_URI") ?? DEFAULT_REDIRECT_URI };
}

const errorDetail = (e: unknown) =>
  e instanceof WahooError ? e.detail : e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e));

async function saveTokens(db: SupabaseClient, connectionId: string, t: WahooTokens) {
  const { error } = await db.rpc("save_oauth_tokens", {
    p_connection: connectionId,
    p_refresh: t.refreshToken,
    p_access: t.accessToken,
    p_expires_at: t.expiresAt.toISOString(),
  });
  if (error) throw error;
}

function tokenStore(db: SupabaseClient, connectionId: string): WahooTokenStore {
  return {
    async access() {
      const { data, error } = await db.rpc("get_connection_token", { p_connection: connectionId });
      if (error) throw error;
      const row = (data as { token: string; expires_at: string | null }[] | null)?.[0];
      return row ? { token: row.token, expiresAt: row.expires_at ? new Date(row.expires_at) : null } : null;
    },
    async refresh() {
      const { data, error } = await db.rpc("get_connection_secret", { p_connection: connectionId });
      if (error) throw error;
      return (data as string | null) ?? null;
    },
    save: (t) => saveTokens(db, connectionId, t),
    async claimRefresh() {
      const { data, error } = await db.rpc("claim_token_refresh", { p_connection: connectionId });
      if (error) throw error;
      return data === true;
    },
  };
}

function saveDeps(db: SupabaseClient, conn: { id: string; user_id: string }): WahooSaveDeps {
  return {
    isKnown: (ids) => knownSourceIds(db, conn.user_id, PROVIDER, ids),
    existsElsewhere: (start) => existsFromOtherSource(db, conn.user_id, PROVIDER, start),
    save: async (a) => {
      await saveActivity(db, { userId: conn.user_id, connectionId: conn.id, providerId: PROVIDER }, a);
    },
  };
}

async function syncConnection(db: SupabaseClient, conn: ConnectionRow, creds: WahooCredentials) {
  const { data: run } = await db.from("sync_runs").insert({ connection_id: conn.id }).select("id").single();
  try {
    const store = tokenStore(db, conn.id);
    const { added, cursor } = await syncWahoo(
      (rejected) => wahooAccessToken(store, creds, { rejected }),
      conn.sync_cursor ?? {},
      saveDeps(db, conn),
    );
    const now = new Date().toISOString();
    await db
      .from("connections")
      .update({ sync_cursor: cursor, last_synced_at: now, status: "active", last_error: null, error_kind: null, error_count: 0 })
      .eq("id", conn.id);
    await db.from("sync_runs").update({ finished_at: now, status: "ok", activities_added: added }).eq("id", run?.id);
    return { connection: conn.id, added };
  } catch (e) {
    const wahoo = e instanceof WahooError ? e : null;
    const msg = wahoo?.message ?? "Er ging iets mis bij het verwerken van je Wahoo-ritten. We proberen het automatisch opnieuw.";
    const kind = wahoo?.kind ?? "other";
    const detail = errorDetail(e);
    console.error(`wahoo-sync ${conn.id}: ${kind} ${detail}`);
    await db
      .from("connections")
      .update({
        last_error: msg,
        error_kind: kind,
        error_count: (conn.error_count ?? 0) + 1,
        // Alleen als de toegang weg is stoppen we met automatisch proberen.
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

async function syncAll(db: SupabaseClient, userId: string | null, creds: WahooCredentials) {
  let q = db.from("connections").select(CONNECTION_COLS).eq("provider_id", PROVIDER).not("secret_id", "is", null);
  q = userId ? q.eq("user_id", userId) : q.eq("status", "active");
  const { data, error } = await q;
  if (error) return json({ error: error.message }, 500);
  const rows = (data ?? []) as ConnectionRow[];
  const results = [];
  for (const c of rows) {
    if (userId || wahooDue(c.sync_cursor, c.last_synced_at)) results.push(await syncConnection(db, c, creds));
  }
  return json({ results });
}

/** Antwoord 500 = Wahoo probeert het later opnieuw. Onbekende gebruiker of niets te doen = gewoon 200. */
async function webhook(db: SupabaseClient, req: Request) {
  const secret = Deno.env.get("WAHOO_WEBHOOK_TOKEN");
  if (!secret) return json({ error: "niet_ingesteld" }, 503);
  const hook = await readWahooWebhook(await req.json().catch(() => null), secret);
  if (hook === "ongeldig") return json({ error: "ongeldig" }, 401);
  if (hook === "negeren") return json({ ok: true });
  try {
    const { data: conn, error } = await db
      .from("connections")
      .select("id, user_id")
      .eq("provider_id", PROVIDER)
      .eq("external_user_id", hook.userId)
      .maybeSingle();
    if (error) throw error;
    if (!conn) return json({ ok: true });
    const deps = saveDeps(db, conn);
    if ((await deps.isKnown([String(hook.workout.id)])).size) return json({ ok: true });
    if (await importWahooWorkout(hook.workout, deps)) {
      const now = new Date().toISOString();
      await db.from("sync_runs").insert({ connection_id: conn.id, finished_at: now, status: "ok", activities_added: 1 });
    }
    return json({ ok: true });
  } catch (e) {
    console.error(`wahoo-sync webhook: ${errorDetail(e)}`);
    return json({ error: "mislukt" }, 500);
  }
}

async function finish(db: SupabaseClient, userId: string, creds: WahooCredentials, code: string, state: string) {
  if (!(await consumeOAuthState(db, userId, PROVIDER, state))) return json({ error: "verlopen" });
  const t = await exchangeWahooCode(code, creds);
  const externalUser = await wahooUserId(t.accessToken);
  const { data: connectionId, error } = await db.rpc("save_oauth_connection", {
    p_user: userId,
    p_provider: PROVIDER,
    p_token: t.refreshToken,
    p_external_user: externalUser,
    p_expires_at: null,
  });
  if (error?.code === "23505") return json({ error: "bezet" });
  if (error) throw error;
  await saveTokens(db, connectionId as string, t);
  // Opnieuw koppelen: de lijst nog eens helemaal langs, want er kan iets gemist zijn. Wat er al is slaan we over.
  const { error: ce } = await db.from("connections").update({ sync_cursor: {} }).eq("id", connectionId);
  if (ce) throw ce;
  return json({ ok: true });
}

async function disconnect(db: SupabaseClient, userId: string, wipe: boolean) {
  const { data: conn, error } = await db
    .from("connections")
    .select("id")
    .eq("provider_id", PROVIDER)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!conn) return json({ ok: true });
  // Ook bij Wahoo opzeggen. Lukt dat niet, dan verwijderen we de koppeling (en de tokens) hier toch.
  try {
    const creds = credentials();
    if (creds) await revokeWahoo(await wahooAccessToken(tokenStore(db, conn.id), creds));
  } catch (e) {
    console.error(`wahoo-sync opzeggen ${conn.id}: ${errorDetail(e)}`);
  }
  // Wissen vóór de koppeling weggaat: mislukt het halverwege, dan kan de gebruiker het opnieuw proberen.
  if (wipe) await deleteActivitiesFrom(db, userId, PROVIDER);
  const { error: de } = await db.from("connections").delete().eq("id", conn.id);
  if (de) throw de;
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "alleen POST" }, 405);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  if (new URL(req.url).pathname.endsWith("/webhook")) return await webhook(db, req);

  const creds = credentials();
  const cronSecret = req.headers.get("x-cron-secret");
  if (cronSecret) {
    const { data: ok } = await db.rpc("check_cron_secret", { p_secret: cronSecret });
    if (!ok) return json({ error: "ongeldig" }, 401);
    return creds ? await syncAll(db, null, creds) : json({ results: [] });
  }

  const jwt = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "niet ingelogd" }, 401);
  const { data: auth, error: authError } = await db.auth.getUser(jwt);
  if (authError || !auth.user) return json({ error: "niet ingelogd" }, 401);
  const userId = auth.user.id;

  const body = (await req.json().catch(() => ({}))) as { mode?: string; code?: unknown; state?: unknown; wipe?: unknown };
  try {
    if (body.mode === "disconnect") return await disconnect(db, userId, body.wipe === true);
    if (!creds) return json({ error: "niet_ingesteld", results: [] });
    if (body.mode === "start") return json({ url: wahooAuthorizeUrl(creds, await createOAuthState(db, userId, PROVIDER)) });
    if (body.mode === "finish") {
      if (typeof body.code !== "string" || typeof body.state !== "string") return json({ error: "ongeldig" }, 400);
      return await finish(db, userId, creds, body.code, body.state);
    }
    return await syncAll(db, userId, creds);
  } catch (e) {
    console.error(`wahoo-sync ${body.mode}: ${errorDetail(e)}`);
    return json({ error: "mislukt" });
  }
});
