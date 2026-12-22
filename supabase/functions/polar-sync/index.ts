/**
 * polar-sync: Polar koppelen, ontkoppelen en trainingen ophalen. Doet zijn eigen authenticatie.
 * - Elke 15 minuten via pg_cron (header x-cron-secret): alle actieve Polar-koppelingen.
 * - Met een gebruikers-JWT, alleen voor jezelf, `mode` in de body:
 *   manual (nu ophalen) · start (adres bij Polar) · finish (code inwisselen) · disconnect
 * Secrets: POLAR_CLIENT_ID, POLAR_CLIENT_SECRET en eventueel POLAR_REDIRECT_URI.
 */
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  deregisterPolarUser,
  exchangePolarCode,
  polarAuthorizeUrl,
  polarConnector,
  type PolarCredentials,
  PolarError,
  registerPolarUser,
} from "../_shared/polar.ts";
import { existsFromOtherSource, knownSourceIds, saveActivity } from "../_shared/store.ts";

const PROVIDER = "polar";
const DEFAULT_REDIRECT_URI = "https://rondje.webfabrik.nl/koppelen/polar";
const STATE_VALID_MIN = 15;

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
}

function credentials(): PolarCredentials | null {
  const clientId = Deno.env.get("POLAR_CLIENT_ID");
  const clientSecret = Deno.env.get("POLAR_CLIENT_SECRET");
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret, redirectUri: Deno.env.get("POLAR_REDIRECT_URI") ?? DEFAULT_REDIRECT_URI };
}

const errorDetail = (e: unknown) =>
  e instanceof PolarError ? e.detail : e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e));

async function syncConnection(db: SupabaseClient, conn: ConnectionRow) {
  const { data: run } = await db.from("sync_runs").insert({ connection_id: conn.id }).select("id").single();
  try {
    const { data: token, error: se } = await db.rpc("get_connection_secret", { p_connection: conn.id });
    if (se) throw se;
    if (!token) throw new Error("Geen token opgeslagen");
    const result = await polarConnector({
      isKnown: (ids) => knownSourceIds(db, conn.user_id, PROVIDER, ids),
      existsElsewhere: (start) => existsFromOtherSource(db, conn.user_id, PROVIDER, start),
    }).fetchNew(token as string, {});
    for (const a of result.activities) {
      await saveActivity(db, { userId: conn.user_id, connectionId: conn.id, providerId: PROVIDER }, a);
    }
    await db
      .from("connections")
      .update({ last_synced_at: new Date().toISOString(), status: "active", last_error: null, error_kind: null, error_count: 0 })
      .eq("id", conn.id);
    await db
      .from("sync_runs")
      .update({ finished_at: new Date().toISOString(), status: "ok", activities_added: result.activities.length })
      .eq("id", run?.id);
    return { connection: conn.id, added: result.activities.length };
  } catch (e) {
    const polar = e instanceof PolarError ? e : null;
    const msg = polar?.message ?? "Er ging iets mis bij het verwerken van je Polar-trainingen. We proberen het automatisch opnieuw.";
    const kind = polar?.kind ?? "other";
    const detail = errorDetail(e);
    console.error(`polar-sync ${conn.id}: ${kind} ${detail}`);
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

async function syncAll(db: SupabaseClient, userId: string | null) {
  let q = db.from("connections").select("id, user_id, error_count").eq("provider_id", PROVIDER).not("secret_id", "is", null);
  q = userId ? q.eq("user_id", userId) : q.eq("status", "active");
  const { data, error } = await q;
  if (error) return json({ error: error.message }, 500);
  const results = [];
  for (const c of (data ?? []) as ConnectionRow[]) results.push(await syncConnection(db, c));
  return json({ results });
}

async function start(db: SupabaseClient, userId: string, creds: PolarCredentials) {
  const state = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
  // Oude pogingen van deze gebruiker opruimen: alleen de laatste telt.
  await db.from("oauth_states").delete().eq("user_id", userId).eq("provider_id", PROVIDER);
  const { error } = await db.from("oauth_states").insert({
    state,
    user_id: userId,
    provider_id: PROVIDER,
    expires_at: new Date(Date.now() + STATE_VALID_MIN * 60_000).toISOString(),
  });
  if (error) throw error;
  return json({ url: polarAuthorizeUrl(creds, state) });
}

/** De state moet van déze gebruiker zijn: zo kan niemand jouw Polar aan zijn account hangen, of andersom. */
async function finish(db: SupabaseClient, userId: string, creds: PolarCredentials, code: string, state: string) {
  const { data: used, error } = await db
    .from("oauth_states")
    .delete()
    .eq("state", state)
    .eq("user_id", userId)
    .eq("provider_id", PROVIDER)
    .gt("expires_at", new Date().toISOString())
    .select("state");
  if (error) throw error;
  if (!used?.length) return json({ error: "verlopen" });

  const t = await exchangePolarCode(code, creds);
  await registerPolarUser(t.token, userId);
  const { error: saveError } = await db.rpc("save_oauth_connection", {
    p_user: userId,
    p_provider: PROVIDER,
    p_token: t.token,
    p_external_user: t.userId,
    p_expires_at: t.expiresAt?.toISOString() ?? null,
  });
  if (saveError?.code === "23505") return json({ error: "bezet" });
  if (saveError) throw saveError;
  return json({ ok: true });
}

async function disconnect(db: SupabaseClient, userId: string) {
  const { data: conn, error } = await db
    .from("connections")
    .select("id, external_user_id")
    .eq("provider_id", PROVIDER)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!conn) return json({ ok: true });
  // Ook bij Polar opzeggen. Lukt dat niet, dan verwijderen we de koppeling (en het token) hier toch.
  try {
    const { data: token } = await db.rpc("get_connection_secret", { p_connection: conn.id });
    if (token && conn.external_user_id) await deregisterPolarUser(token as string, conn.external_user_id);
  } catch (e) {
    console.error(`polar-sync opzeggen ${conn.id}: ${errorDetail(e)}`);
  }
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

  const cronSecret = req.headers.get("x-cron-secret");
  if (cronSecret) {
    const { data: ok } = await db.rpc("check_cron_secret", { p_secret: cronSecret });
    return ok ? await syncAll(db, null) : json({ error: "ongeldig" }, 401);
  }

  const jwt = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "niet ingelogd" }, 401);
  const { data: auth, error: authError } = await db.auth.getUser(jwt);
  if (authError || !auth.user) return json({ error: "niet ingelogd" }, 401);
  const userId = auth.user.id;

  const body = (await req.json().catch(() => ({}))) as { mode?: string; code?: unknown; state?: unknown };
  try {
    if (body.mode === "disconnect") return await disconnect(db, userId);
    if (body.mode === "start" || body.mode === "finish") {
      const creds = credentials();
      if (!creds) return json({ error: "niet_ingesteld" });
      if (body.mode === "start") return await start(db, userId, creds);
      if (typeof body.code !== "string" || typeof body.state !== "string") return json({ error: "ongeldig" }, 400);
      return await finish(db, userId, creds, body.code, body.state);
    }
    return await syncAll(db, userId);
  } catch (e) {
    console.error(`polar-sync ${body.mode}: ${errorDetail(e)}`);
    return json({ error: "mislukt" });
  }
});
