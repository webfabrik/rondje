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
      share_fields: null,
      share_hide_ends: false,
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
  { id: "a2", name: "Loopband", sport: "run", distance_m: 2320, moving_time_s: 783, elevation_gain_m: null, favorite: true },
  { id: "a3", name: "Roeien binnen", sport: "other", distance_m: null, moving_time_s: 517, elevation_gain_m: null },
].map((a, i) => ({
  sub_sport: null,
  start_time: `2026-11-${25 - i}T12:00:00Z`,
  elapsed_time_s: a.moving_time_s,
  avg_heart_rate: null,
  provider_id: "garmin",
  route_preview: null,
  favorite: false,
  event_type: null,
  route_group: null,
  route_id: null,
  repeat_count: 0,
  ...a,
}));

// search_activities / activity_months: genoeg van de filters om de lijst te testen.
function filterActivities(f = {}) {
  return ACTIVITIES.filter(
    (a) =>
      (!f.sport || a.sport === f.sport) &&
      (!f.favorite || a.favorite) &&
      (!f.q || (a.name ?? "").toLowerCase().includes(String(f.q).toLowerCase())) &&
      (f.min_m == null || (a.distance_m ?? 0) >= f.min_m) &&
      (f.max_m == null || (a.distance_m ?? 0) < f.max_m) &&
      (f.min_mps == null || (a.distance_m ?? 0) / (a.moving_time_s || 1) >= f.min_mps) &&
      (f.max_mps == null || (a.distance_m ?? 0) / (a.moving_time_s || 1) < f.max_mps) &&
      (!f.not_sport || a.sport !== f.not_sport) &&
      (!f.not_favorite || !a.favorite) &&
      (f.not_min_m == null ||
        a.distance_m == null ||
        !(a.distance_m >= f.not_min_m && (f.not_max_m == null || a.distance_m < f.not_max_m))),
  );
}

// Activiteit met GPS voor de detailpagina en de deelknop (id moet een uuid zijn).
export const DETAIL_ID = "00000000-0000-4000-8000-0000000000a1";
const DETAIL = {
  ...ACTIVITIES[0],
  id: DETAIL_ID,
  name: "Rondje Noordwijk",
  elevation_loss_m: 150,
  avg_speed_mps: 7.9,
  max_speed_mps: 13.1,
  normalized_power_w: null,
  max_heart_rate: 171,
  avg_heart_rate: 142,
  avg_cadence: 86,
  avg_power_w: null,
  calories: 1210,
  raw_file_path: null,
};

// Openbare deellink: "e2e-deel-token" bestaat, al het andere niet.
export const SHARE_TOKEN = "e2e-deel-token";
function sharedStreams(n = 600) {
  const time_s = [], lat = [], lng = [], altitude_m = [], distance_m = [], heart_rate = [], speed_mps = [];
  let d = 0;
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * Math.PI * 2;
    lat.push(52.24 + 0.06 * Math.sin(t) + 0.01 * Math.sin(5 * t));
    lng.push(4.44 + 0.1 * Math.cos(t) * (1 + 0.25 * Math.sin(3 * t)));
    altitude_m.push(8 + 18 * Math.sin(2 * t) ** 2);
    if (i) d += 75160 / (n - 1);
    distance_m.push(d);
    time_s.push(i * 16);
    heart_rate.push(Math.round(135 + 15 * Math.sin(4 * t)));
    speed_mps.push(7.9 + Math.sin(7 * t));
  }
  return { time_s, lat, lng, altitude_m, distance_m, heart_rate, speed_mps, cadence: null, power_w: null, temperature_c: null };
}
const SHARED = {
  token: SHARE_TOKEN,
  owner_name: "Lijst Renner",
  units: "metric",
  fields: ["map", "start_time", "speed", "elevation", "heart_rate", "power", "cadence", "calories", "temperature", "charts", "splits"],
  hide_ends: false,
  max_heart_rate: 190,
  hr_zones: null,
  activity: Object.fromEntries(Object.entries(DETAIL).filter(([k]) => !["id", "route_preview", "raw_file_path"].includes(k))),
  streams: sharedStreams(),
};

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
const WAHOO_CONNECTION = {
  ...GARMIN_CONNECTION,
  id: "00000000-0000-4000-8000-0000000000c2",
  provider_id: "wahoo",
  backfill_status: null,
  backfill_before: null,
  backfill_count: 0,
  backfill_started_at: null,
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
    if (grant === "pkce" && body.auth_code === "e2e-google-code" && body.code_verifier) {
      return send(res, 200, session(USERS[TEST_USER.email].user));
    }
    return send(res, 400, { msg: "unsupported grant" });
  }
  if (path === "/auth/v1/settings") return send(res, 200, { external: { email: true, google: true }, disable_signup: false });
  // Google: het echte Supabase stuurt eerst naar Google, de nep-versie meteen terug met een code of fout.
  if (path === "/auth/v1/authorize") {
    const back = new URL(url.searchParams.get("redirect_to"));
    if (back.searchParams.get("next") === "/routes?e2e=niet-uitgenodigd") {
      back.searchParams.set("error", "server_error");
      back.searchParams.set("error_code", "unexpected_failure");
      back.searchParams.set("error_description", "Database error saving new user");
    } else {
      back.searchParams.set("code", "e2e-google-code");
    }
    return send(res, 302, undefined, { location: back.toString() });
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

  // --- Activiteitenlijst met filters en tijdlijn ---
  if (path === "/rest/v1/rpc/search_activities" || path === "/rest/v1/rpc/activity_months") {
    const body = await readBody(req);
    const me = whoami(req);
    let rows = me === USERS[LIST_USER.email] ? filterActivities(body.f) : [];
    if (path.endsWith("activity_months")) {
      const months = new Map();
      for (const a of rows) {
        const key = `${a.start_time.slice(0, 7)}-01`;
        const m = months.get(key) ?? { month: key, activities: 0, distance_m: 0 };
        m.activities += 1;
        m.distance_m += a.distance_m ?? 0;
        months.set(key, m);
      }
      return send(res, 200, [...months.values()]);
    }
    if (body.p_before) rows = rows.filter((a) => a.start_time < body.p_before);
    if (body.p_after) rows = rows.filter((a) => a.start_time > body.p_after).reverse();
    return send(res, 200, rows.slice(0, body.p_limit ?? 30));
  }

  // --- Inzichten → Plekken: lijnen van alle activiteiten met GPS ---
  if (path === "/rest/v1/rpc/activity_map_lines") {
    await readBody(req);
    const me = whoami(req);
    if (me !== USERS[LIST_USER.email]) return send(res, 200, []);
    const s = sharedStreams(60);
    return send(res, 200, [
      {
        id: DETAIL_ID,
        name: "Noordwijk Road Cycling",
        sport: "ride",
        start_time: DETAIL.start_time,
        distance_m: DETAIL.distance_m,
        start_lng: s.lng[0],
        start_lat: s.lat[0],
        coords: s.lng.map((x, i) => [x, s.lat[i]]),
      },
    ]);
  }

  // --- Handmatig een activiteit toevoegen: geeft het id van de bekende detailactiviteit terug ---
  if (path === "/rest/v1/rpc/create_manual_activity") {
    const body = await readBody(req);
    if (!whoami(req)) return send(res, 401, { code: "42501", message: "Niet ingelogd" });
    if (!body.p?.sport || !(body.p.elapsed_time_s > 0)) return send(res, 400, { code: "22023", message: "Duur ongeldig" });
    return send(res, 200, DETAIL_ID);
  }

  // --- Openbare deellink (ook zonder ingelogde gebruiker) ---
  if (path === "/rest/v1/rpc/get_shared_activity") {
    const body = await readBody(req);
    return send(res, 200, body.p_token === SHARE_TOKEN ? SHARED : null);
  }

  // Activiteit verwijderen: geeft het pad van het .FIT-bestand terug (hier geen).
  if (path === "/rest/v1/rpc/delete_activity") {
    const body = await readBody(req);
    return body.p_id === DETAIL_ID && whoami(req) === USERS[LIST_USER.email]
      ? send(res, 200, null)
      : send(res, 404, { code: "P0002", message: "Activiteit niet gevonden" });
  }

  // --- REST (PostgREST) ---
  if (path.startsWith("/rest/v1/")) {
    const table = path.slice("/rest/v1/".length);
    const wantsObject = (req.headers.accept ?? "").includes("vnd.pgrst.object");
    if (req.method !== "GET" && req.method !== "HEAD") {
      const body = await readBody(req);
      if (table === "activity_shares" && req.method === "POST") {
        return send(res, 201, { token: SHARE_TOKEN, activity_id: body.activity_id, created_at: "2026-12-20T12:00:00Z" });
      }
      return send(res, wantsObject ? 200 : 201, wantsObject ? { id: "00000000-0000-4000-8000-0000000000aa" } : []);
    }
    const me = whoami(req);
    const listQuery = url.searchParams.get("order")?.startsWith("start_time") && !url.searchParams.has("id");
    const detailQuery = url.searchParams.get("id") === `eq.${DETAIL_ID}`;
    const rows =
      table === "activities" && detailQuery && me === USERS[LIST_USER.email]
        ? [DETAIL]
        : table === "profiles"
        ? me ? [me.profile] : []
        : table === "activities" && me === USERS[LIST_USER.email] && listQuery
          ? ACTIVITIES
          : table === "connections" && me === USERS[LIST_USER.email]
            ? [GARMIN_CONNECTION, WAHOO_CONNECTION]
            : table === "providers"
            ? [{ id: "garmin" }, { id: "polar" }, { id: "wahoo" }]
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
  // Nu ophalen (sync-icoon en Jij-pagina).
  if (path === "/functions/v1/garmin-sync") return send(res, 200, { results: [{ added: 2 }] });
  // Polar en Wahoo koppelen: de echte bron stuurt na toestemming terug naar /koppelen/<bron>, de nep-versie meteen.
  const source = path.match(/^\/functions\/v1\/(polar|wahoo)-sync$/)?.[1];
  if (source) {
    const body = await readBody(req);
    if (body.mode === "start") {
      return send(res, 200, { url: `${req.headers.origin}/koppelen/${source}?code=e2e-${source}-code&state=e2e-state` });
    }
    if (body.mode === "finish") {
      return send(res, 200, body.code === `e2e-${source}-code` && body.state === "e2e-state" ? { ok: true } : { error: "verlopen" });
    }
    return send(res, 200, body.mode === "disconnect" ? { ok: true } : { results: [{ added: 0 }] });
  }
  if (path.startsWith("/functions/v1/")) return send(res, 200, { ok: true });
  send(res, 404, { msg: `nep-supabase kent ${req.method} ${path} niet` });
});

server.listen(PORT, "127.0.0.1", () => console.log(`nep-supabase luistert op http://127.0.0.1:${PORT}`));
