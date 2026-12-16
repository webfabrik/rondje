// Nep-Supabase voor de e2e-tests: een klein HTTP-servertje dat net genoeg van
// Auth (GoTrue) en de REST-API (PostgREST) nadoet om in te loggen en de
// pagina's te laden. Geen echte database, geen geheimen, geen netwerk.
//
// Start: node e2e/mock-supabase.mjs (poort via MOCK_SUPABASE_PORT, standaard 54321).
import http from "node:http";

const PORT = Number(process.env.MOCK_SUPABASE_PORT ?? 54321);
export const TEST_USER = { email: "test@rondje.local", password: "geheim-wachtwoord" };
const USER_ID = "00000000-0000-4000-8000-000000000001";

const user = {
  id: USER_ID,
  aud: "authenticated",
  role: "authenticated",
  email: TEST_USER.email,
  email_confirmed_at: "2026-01-01T00:00:00Z",
  app_metadata: { provider: "email" },
  user_metadata: { full_name: "Test Renner" },
  created_at: "2026-01-01T00:00:00Z",
};

const profile = {
  id: USER_ID,
  email: TEST_USER.email,
  display_name: "Test Renner",
  role: "admin",
  units: "metric",
  max_heart_rate: 190,
  resting_heart_rate: 50,
  hr_zones: null,
  created_at: "2026-01-01T00:00:00Z",
};

const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");

/** Niet-ondertekende HS256-achtige JWT: auth-js controleert die via GET /auth/v1/user. */
function accessToken() {
  const now = Math.floor(Date.now() / 1000);
  return [
    b64url({ alg: "HS256", typ: "JWT" }),
    b64url({ sub: USER_ID, email: TEST_USER.email, role: "authenticated", aud: "authenticated", iat: now, exp: now + 3600, session_id: "e2e" }),
    "nep-handtekening",
  ].join(".");
}

function session() {
  return {
    access_token: accessToken(),
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: "e2e-refresh",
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

const authed = (req) => /^Bearer .+\..+\..+/.test(req.headers.authorization ?? "") && !req.headers.authorization.includes("sb_publishable");

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const path = url.pathname;
  if (req.method === "OPTIONS") return send(res, 204);

  // --- Auth ---
  if (path === "/auth/v1/token") {
    const body = await readBody(req);
    const grant = url.searchParams.get("grant_type");
    if (grant === "password") {
      if (body.email === TEST_USER.email && body.password === TEST_USER.password) return send(res, 200, session());
      return send(res, 400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
    }
    if (grant === "refresh_token") return send(res, 200, session());
    return send(res, 400, { msg: "unsupported grant" });
  }
  if (path === "/auth/v1/user") return authed(req) ? send(res, 200, user) : send(res, 401, { msg: "invalid JWT" });
  if (path === "/auth/v1/logout") return send(res, 204);
  if (path === "/auth/v1/recover") return send(res, 200, {});
  if (path.startsWith("/auth/v1/.well-known/jwks.json")) return send(res, 200, { keys: [] });

  // --- REST (PostgREST) ---
  if (path.startsWith("/rest/v1/")) {
    const table = path.slice("/rest/v1/".length);
    const wantsObject = (req.headers.accept ?? "").includes("vnd.pgrst.object");
    if (req.method !== "GET" && req.method !== "HEAD") {
      await readBody(req);
      return send(res, wantsObject ? 200 : 201, wantsObject ? { id: "00000000-0000-4000-8000-0000000000aa" } : []);
    }
    const rows = table === "profiles" ? [profile] : table.startsWith("rpc/") ? [] : [];
    if (wantsObject) return rows.length === 1 ? send(res, 200, rows[0]) : send(res, 406, { code: "PGRST116", message: "no rows" });
    return send(res, 200, rows, { "content-range": `0-${Math.max(rows.length - 1, 0)}/${rows.length}` });
  }

  if (path.startsWith("/functions/v1/")) return send(res, 200, { ok: true });
  send(res, 404, { msg: `nep-supabase kent ${req.method} ${path} niet` });
});

server.listen(PORT, "127.0.0.1", () => console.log(`nep-supabase luistert op http://127.0.0.1:${PORT}`));
