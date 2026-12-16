// Nep-Supabase voor de e2e-tests: een klein HTTP-servertje dat net genoeg van
// Auth (GoTrue) en de REST-API (PostgREST) nadoet om in te loggen en de
// pagina's te laden. Geen echte database, geen geheimen, geen netwerk.
//
// Start: node e2e/mock-supabase.mjs (poort via MOCK_SUPABASE_PORT, standaard 54321).
import http from "node:http";

const PORT = Number(process.env.MOCK_SUPABASE_PORT ?? 54321);
export const TEST_USER = { email: "test@rondje.local", password: "geheim-wachtwoord" };
// Tweede gebruiker mét activiteiten (voor de lijst-layout); de eerste heeft er geen.
export const LIST_USER = { email: "lijst@rondje.local", password: "geheim-wachtwoord" };

// Eenmalige tokens voor /auth/confirm: "e2e-<type>-<iets unieks>". Elk werkt precies één keer.
const USED_TOKENS = new Set();

function makeUser(id, email, name, role) {
  return {
    user: {
      id,
      aud: "authenticated",
      role: "authenticated",
      email,
      email_confirmed_at: "2026-01-01T00:00:00Z",
      app_metadata: { provider: "email" },
      user_metadata: { full_name: name },
      created_at: "2026-01-01T00:00:00Z",
    },
    profile: {
      id,
      email,
      display_name: name,
      role,
      units: "metric",
      max_heart_rate: 190,
      resting_heart_rate: 50,
      hr_zones: null,
      created_at: "2026-01-01T00:00:00Z",
    },
  };
}

const USERS = {
  [TEST_USER.email]: makeUser("00000000-0000-4000-8000-000000000001", TEST_USER.email, "Test Renner", "admin"),
  [LIST_USER.email]: makeUser("00000000-0000-4000-8000-000000000002", LIST_USER.email, "Lijst Renner", "member"),
};
const byId = (id) => Object.values(USERS).find((u) => u.user.id === id);

// Activiteiten van LIST_USER: bewust met ontbrekende afstand, stijging of tijd.
const ACTIVITIES = [
  { id: "a1", name: "Rit met alles", sport: "ride", distance_m: 75160, moving_time_s: 9540, elevation_gain_m: 159 },
  { id: "a2", name: "Loopband", sport: "run", distance_m: 2320, moving_time_s: 783, elevation_gain_m: null },
  { id: "a3", name: "Roeien binnen", sport: "other", distance_m: null, moving_time_s: 517, elevation_gain_m: null },
].map((a, i) => ({
  sub_sport: null,
  start_time: `2026-11-${25 - i}T12:00:00Z`,
  elapsed_time_s: a.moving_time_s,
  avg_heart_rate: null,
  provider_id: "garmin",
  route_preview: null,
  ...a,
}));

const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");

/** Niet-ondertekende HS256-achtige JWT: auth-js controleert die via GET /auth/v1/user. */
function accessToken(user) {
  const now = Math.floor(Date.now() / 1000);
  return [
    b64url({ alg: "HS256", typ: "JWT" }),
    b64url({ sub: user.id, email: user.email, role: "authenticated", aud: "authenticated", iat: now, exp: now + 3600, session_id: "e2e" }),
    "nep-handtekening",
  ].join(".");
}

function session(user) {
  return {
    access_token: accessToken(user),
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: `e2e-refresh:${user.id}`,
    user,
  };
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
    "access-control-expose-headers": "content-range",
    ...headers,
  });
  res.end(body === undefined ? "" : JSON.stringify(body));
}

async function readBody(req) {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/** Ingelogde gebruiker uit de Bearer-JWT (of null). */
function whoami(req) {
  const m = (req.headers.authorization ?? "").match(/^Bearer ([^.]+)\.([^.]+)\.(.+)$/);
  if (!m) return null;
  try {
    return byId(JSON.parse(Buffer.from(m[2], "base64url").toString()).sub) ?? null;
  } catch {
    return null;
  }
}

/** Garmin-koppeling van LIST_USER met een lopende backfill, zodat Instellingen die tak server-side rendert. */
const GARMIN_CONNECTION = {
  id: "00000000-0000-4000-8000-0000000000c1",
  provider_id: "garmin",
  status: "active",
  last_synced_at: "2026-12-16T20:17:00Z",
  last_error: null,
  error_kind: null,
  error_count: 0,
  created_at: "2026-12-16T12:00:00Z",
  backfill_status: "running",
  backfill_before: "2025-03-01T00:00:00Z",
  backfill_count: 42,
  backfill_started_at: "2026-12-16T21:00:00Z",
  backfill_finished_at: null,
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const path = url.pathname;
  if (req.method === "OPTIONS") return send(res, 204);

  // --- Auth ---
  if (path === "/auth/v1/token") {
    const body = await readBody(req);
    const grant = url.searchParams.get("grant_type");
    if (grant === "password") {
      const u = USERS[body.email];
      if (u && body.password === TEST_USER.password) return send(res, 200, session(u.user));
      return send(res, 400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
    }
    if (grant === "refresh_token") {
      const u = byId(String(body.refresh_token ?? "").split(":")[1]) ?? USERS[TEST_USER.email];
      return send(res, 200, session(u.user));
    }
    return send(res, 400, { msg: "unsupported grant" });
  }
  if (path === "/auth/v1/verify" && req.method === "POST") {
    const body = await readBody(req);
    const hash = String(body.token_hash ?? "");
    if (!hash.startsWith(`e2e-${body.type}-`) || USED_TOKENS.has(hash)) {
      return send(res, 403, { code: 403, error_code: "otp_expired", msg: "Email link is invalid or has expired" });
    }
    USED_TOKENS.add(hash); // eenmalig, net als echt
    return send(res, 200, session(USERS[TEST_USER.email].user));
  }
  if (path === "/auth/v1/user") {
    const me = whoami(req);
    if (req.method === "PUT" && me) return send(res, 200, me.user); // wachtwoord wijzigen
    return me ? send(res, 200, me.user) : send(res, 401, { msg: "invalid JWT" });
  }
  if (path === "/auth/v1/logout") return send(res, 204);
  if (path === "/auth/v1/recover") return send(res, 200, {});
  if (path.startsWith("/auth/v1/.well-known/jwks.json")) return send(res, 200, { keys: [] });

  // --- Beheer: lijst met gebruikers (alleen voor de admin) ---
  if (path === "/rest/v1/rpc/admin_list_users") {
    await readBody(req);
    const me = whoami(req);
    if (me?.profile.role !== "admin") return send(res, 403, { code: "42501", message: "alleen admins" });
    const rows = Object.values(USERS).map(({ user, profile }, i) => ({
      id: user.id,
      email: user.email,
      display_name: profile.display_name,
      role: profile.role,
      created_at: user.created_at,
      last_sign_in_at: "2026-12-16T20:07:00Z", // bestaande gebruikers: al eens ingelogd
      banned_until: null,
      activity_count: i === 0 ? 0 : ACTIVITIES.length,
      last_activity_at: i === 0 ? null : ACTIVITIES[0].start_time,
      garmin_status: i === 0 ? null : "active",
      garmin_last_synced_at: i === 0 ? null : "2026-12-16T20:17:00Z",
      garmin_last_error: null,
    }));
    return send(res, 200, rows);
  }

  // --- Beheer: voortgang volledige Garmin-geschiedenis ---
  if (path === "/rest/v1/rpc/admin_garmin_backfill") {
    await readBody(req);
    const me = whoami(req);
    if (me?.profile.role !== "admin") return send(res, 403, { code: "42501", message: "alleen admins" });
    const lijst = USERS[LIST_USER.email];
    return send(res, 200, [
      { user_id: lijst.user.id, first_activity_at: ACTIVITIES.at(-1).start_time, backfill_status: "running", backfill_before: "2025-03-01T00:00:00Z", backfill_count: 42 },
    ]);
  }

  // --- REST (PostgREST) ---
  if (path.startsWith("/rest/v1/")) {
    const table = path.slice("/rest/v1/".length);
    const wantsObject = (req.headers.accept ?? "").includes("vnd.pgrst.object");
    if (req.method !== "GET" && req.method !== "HEAD") {
      await readBody(req);
      return send(res, wantsObject ? 200 : 201, wantsObject ? { id: "00000000-0000-4000-8000-0000000000aa" } : []);
    }
    const me = whoami(req);
    const listQuery = url.searchParams.get("order")?.startsWith("start_time") && !url.searchParams.has("id");
    const rows =
      table === "profiles"
        ? me ? [me.profile] : []
        : table === "activities" && me === USERS[LIST_USER.email] && listQuery
          ? ACTIVITIES
          : table === "connections" && me === USERS[LIST_USER.email]
            ? [GARMIN_CONNECTION]
            : [];
    if (wantsObject) return rows.length === 1 ? send(res, 200, rows[0]) : send(res, 406, { code: "PGRST116", message: "no rows" });
    return send(res, 200, rows, { "content-range": `0-${Math.max(rows.length - 1, 0)}/${rows.length}` });
  }

  if (path === "/functions/v1/admin-users") {
    const body = await readBody(req);
    // Lange link, net als de echte (token_hash van 56 tekens): die maakte de melding breed.
    if (body.action === "login_link" || body.action === "invite") {
      const type = body.action === "invite" ? "invite" : "recovery";
      return send(res, 200, { ok: true, link: `${body.redirectTo}/auth/confirm?token_hash=e2e-${type}-${"a".repeat(56)}&type=${type}&next=%2Fwelkom` });
    }
    return send(res, 200, { ok: true });
  }
  if (path.startsWith("/functions/v1/")) return send(res, 200, { ok: true });
  send(res, 404, { msg: `nep-supabase kent ${req.method} ${path} niet` });
});

server.listen(PORT, "127.0.0.1", () => console.log(`nep-supabase luistert op http://127.0.0.1:${PORT}`));
