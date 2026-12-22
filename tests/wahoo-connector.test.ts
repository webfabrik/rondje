import { test } from "node:test";
import assert from "node:assert/strict";
import { Encoder, Profile } from "@garmin/fitsdk";
import {
  downloadWahooWorkout,
  exchangeWahooCode,
  isWahooFileUrl,
  readWahooWebhook,
  revokeWahoo,
  syncWahoo,
  WAHOO_MAX_PER_RUN,
  wahooAccessToken,
  wahooAuthorizeUrl,
  wahooDue,
  WahooError,
  wahooSport,
  wahooSummary,
  type WahooTokens,
  type WahooTokenStore,
  type WahooWorkout,
} from "../supabase/functions/_shared/wahoo.ts";

const creds = { clientId: "id", clientSecret: "geheim", redirectUri: "https://rondje.example/koppelen/wahoo" };
const m = (o: object) => o as never;
const START = new Date("2026-12-01T08:00:00Z");

function makeFit(sport = "cycling"): Uint8Array {
  const enc = new Encoder();
  enc.onMesg(Profile.MesgNum.FILE_ID, m({ type: "activity", manufacturer: "wahooFitness", product: 0, timeCreated: START }));
  enc.onMesg(Profile.MesgNum.RECORD, m({ timestamp: START, distance: 0, power: 200 }));
  enc.onMesg(Profile.MesgNum.RECORD, m({ timestamp: new Date(START.getTime() + 1000), distance: 8, power: 210 }));
  enc.onMesg(Profile.MesgNum.SESSION, m({
    timestamp: new Date(START.getTime() + 2000), startTime: START, sport, subSport: "generic",
    totalElapsedTime: 2, totalTimerTime: 2, totalDistance: 8,
  }));
  return enc.close();
}

const workout = (id: number, extra: Partial<WahooWorkout> = {}): WahooWorkout => ({
  id,
  starts: START.toISOString(),
  name: "Cycling",
  workout_type_id: 15,
  workout_summary: {
    distance_accum: "24909.71", duration_active_accum: "3600.0", duration_total_accum: "3900.0", ascent_accum: "51.0",
    heart_rate_avg: "0.0", power_avg: "180.4", speed_avg: "6.92", calories_accum: "700.0", time_zone: "Europe/Amsterdam",
    file: { url: `https://cdn.wahooligan.com/${id}.fit` },
  },
  ...extra,
});
const fitResponse = (sport?: string) => new Response(makeFit(sport) as BodyInit);

/** Nep-Wahoo: één lange lijst, verdeeld over pagina's van 30. */
function fakeWahoo(all: WahooWorkout[]) {
  const lists: number[] = [];
  const fetchFn = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (url.hostname === "cdn.wahooligan.com") return fitResponse();
    const page = Number(url.searchParams.get("page"));
    lists.push(page);
    return Response.json({ workouts: all.slice((page - 1) * 30, page * 30), total: all.length, page, per_page: 30 });
  }) as typeof fetch;
  const saved: string[] = [];
  const deps = {
    fetchFn,
    isKnown: async (ids: string[]) => new Set(ids.filter((i) => saved.includes(i))),
    existsElsewhere: async () => false,
    save: async (a: { sourceId: string }) => void saved.push(a.sourceId),
  };
  return { deps, lists, saved };
}
const token = async () => "tok";

function memoryStore(access: { token: string; expiresAt: Date } | null, refresh: string | null, claim = true) {
  const s = { access, refresh, saved: [] as WahooTokens[] };
  const store: WahooTokenStore = {
    access: async () => s.access,
    refresh: async () => s.refresh,
    save: async (t) => {
      s.saved.push(t);
      s.access = { token: t.accessToken, expiresAt: t.expiresAt };
      s.refresh = t.refreshToken;
    },
    claimRefresh: async () => claim,
  };
  return { s, store };
}
const inOneHour = () => new Date(Date.now() + 3600_000);
const tokenFetch = (async (_u: unknown, init?: RequestInit) => {
  const p = new URLSearchParams(String(init?.body));
  assert.equal(p.get("client_secret"), "geheim");
  return Response.json({ access_token: "nieuw", refresh_token: "r2", expires_in: 7200 });
}) as typeof fetch;

test("toestemmingsadres bevat client, terugkeeradres, scopes en state", () => {
  const u = new URL(wahooAuthorizeUrl(creds, "abc"));
  assert.equal(u.origin + u.pathname, "https://api.wahooligan.com/oauth/authorize");
  assert.deepEqual(Object.fromEntries(u.searchParams), {
    client_id: "id", redirect_uri: creds.redirectUri, scope: "user_read workouts_read offline_data", response_type: "code", state: "abc",
  });
});

test("code inwisselen; een fout lekt het antwoord niet en onze eigen fout telt niet als ingetrokken toegang", async () => {
  const t = await exchangeWahooCode("c", creds, tokenFetch, new Date("2026-12-22T00:00:00Z"));
  assert.deepEqual(t, { accessToken: "nieuw", refreshToken: "r2", expiresAt: new Date("2026-12-22T02:00:00Z") });
  const fail = (error: string) => (async () => Response.json({ error, uitleg: "vertrouwelijk" }, { status: 401 })) as typeof fetch;
  await assert.rejects(exchangeWahooCode("c", creds, fail("invalid_grant")), (e: WahooError) => e.kind === "auth" && !e.detail.includes("vertrouwelijk"));
  await assert.rejects(exchangeWahooCode("c", creds, fail("invalid_client")), (e: WahooError) => e.kind === "other");
});

test("geldig token wordt hergebruikt, verlopen of geweigerd token vernieuwd en eerst bewaard", async () => {
  const valid = memoryStore({ token: "oud", expiresAt: inOneHour() }, "r1");
  assert.equal(await wahooAccessToken(valid.store, creds, { fetchFn: tokenFetch }), "oud");
  assert.equal(await wahooAccessToken(valid.store, creds, { fetchFn: tokenFetch, rejected: "oud" }), "nieuw");
  assert.equal(valid.s.refresh, "r2");
  const expired = memoryStore({ token: "oud", expiresAt: new Date(0) }, "r1");
  assert.equal(await wahooAccessToken(expired.store, creds, { fetchFn: tokenFetch }), "nieuw");
  assert.equal(expired.s.saved.length, 1);
  await assert.rejects(wahooAccessToken(memoryStore(null, null).store, creds), (e: WahooError) => e.kind === "auth");
});

test("vernieuwt een andere run al, dan wachten we op dat token", async () => {
  const other = memoryStore({ token: "oud", expiresAt: new Date(0) }, "r1", false);
  setTimeout(() => (other.s.access = { token: "van-de-ander", expiresAt: inOneHour() }), 15);
  const never = (async () => assert.fail("mag niet zelf vernieuwen")) as unknown as typeof fetch;
  assert.equal(await wahooAccessToken(other.store, creds, { fetchFn: never, waitMs: 10 }), "van-de-ander");
  const stuck = memoryStore(null, "r1", false);
  await assert.rejects(wahooAccessToken(stuck.store, creds, { waitMs: 1 }), (e: WahooError) => e.kind === "other");
});

test("opzeggen: al weg is ook goed", async () => {
  const status = (s: number) => (async () => new Response(null, { status: s })) as typeof fetch;
  await revokeWahoo("tok", status(404));
  await assert.rejects(revokeWahoo("tok", status(500)));
});

test("sporten en samenvatting met getallen als tekst", () => {
  assert.deepEqual(wahooSport(68), { sport: "ride", subSport: "indoor_cycling" });
  assert.equal(wahooSport(17).sport, "other"); // motorrijden is geen rit
  assert.equal(wahooSport(null).sport, "other");
  const a = wahooSummary(workout(1))!;
  assert.equal(a.sport, "ride");
  assert.equal(a.distanceM, 24909.71);
  assert.equal(a.movingTimeS, 3600);
  assert.equal(a.elapsedTimeS, 3900);
  assert.equal(a.avgHeartRate, undefined); // 0 = geen sensor
  assert.equal(wahooSummary(workout(1, { workout_summary: null })), null);
});

test(".FIT wint van de samenvatting; de soort vult aan wat het bestand niet weet", async () => {
  const a = (await downloadWahooWorkout(workout(1), (async () => fitResponse()) as typeof fetch))!;
  assert.equal(a.distanceM, 8);
  assert.equal(a.subSport, "road_biking");
  assert.equal(a.timezone, "Europe/Amsterdam");
  assert.equal(a.rawFile?.format, "fit");
  const b = (await downloadWahooWorkout(workout(2), (async () => fitResponse("generic")) as typeof fetch))!;
  assert.equal(b.sport, "ride");
});

test("zonder .FIT: eerst een dag wachten, dan de samenvatting", async () => {
  const gone = (async () => new Response(null, { status: 404 })) as typeof fetch;
  const at = (h: number) => new Date(START.getTime() + h * 3600_000);
  assert.equal(await downloadWahooWorkout(workout(1), gone, at(2)), null);
  assert.equal((await downloadWahooWorkout(workout(1), gone, at(25)))?.extra?.summaryOnly, true);
  const broken = (async () => new Response("geen fit")) as typeof fetch;
  assert.equal((await downloadWahooWorkout(workout(1), broken, at(25)))?.extra?.summaryOnly, true);
  const down = (async () => new Response(null, { status: 503 })) as typeof fetch;
  await assert.rejects(downloadWahooWorkout(workout(1), down, at(25)), (e: WahooError) => e.kind === "source_down");
});

test("alleen bestanden van Wahoo zelf", async () => {
  assert.equal(isWahooFileUrl("https://cdn.wahooligan.com/a.fit"), true);
  for (const u of ["http://cdn.wahooligan.com/a.fit", "https://wahooligan.com.kwaad.nl/a", "https://kwaadwahooligan.com/a", "https://169.254.169.254/", "x"]) {
    assert.equal(isWahooFileUrl(u), false, u);
  }
  const never = (async () => assert.fail("mag niet ophalen")) as unknown as typeof fetch;
  const w = workout(1);
  w.workout_summary!.file = { url: "https://kwaad.nl/a.fit" };
  await assert.rejects(downloadWahooWorkout(w, never), WahooError);
});

test("de hele geschiedenis komt binnen, ook als er onderweg een rit bij komt", async () => {
  const all = Array.from({ length: 65 }, (_, i) => workout(100 - i));
  const f = fakeWahoo(all);
  let cursor = {};
  let runs = 0;
  while (!("historyDone" in cursor) && runs < 20) {
    const r = await syncWahoo(token, cursor, f.deps);
    assert.ok(r.added <= WAHOO_MAX_PER_RUN);
    cursor = r.cursor;
    if (++runs === 4) all.unshift(workout(101));
  }
  assert.equal(new Set(f.saved).size, f.saved.length);
  assert.equal(f.saved.length, 65); // 101 staat op pagina 1, die is al geweest
  const r = await syncWahoo(token, cursor, f.deps);
  assert.deepEqual(r, { added: 1, cursor: { historyDone: true } });
});

test("gepland, dubbel of al bekend wordt overgeslagen", async () => {
  const f = fakeWahoo([workout(1), workout(2, { workout_summary: null }), workout(3, { starts: "2026-11-01T08:00:00Z" })]);
  f.saved.push("1");
  const r = await syncWahoo(token, {}, { ...f.deps, existsElsewhere: async (s) => s.getUTCMonth() === 10 });
  assert.deepEqual(r, { added: 0, cursor: { historyDone: true } });
});

test("na de geschiedenis: één lijstverzoek, en rest blijft liggen voor de volgende run", async () => {
  const f = fakeWahoo(Array.from({ length: 40 }, (_, i) => workout(i + 1)));
  const r = await syncWahoo(token, { historyDone: true }, f.deps);
  assert.deepEqual(r, { added: WAHOO_MAX_PER_RUN, cursor: { historyDone: true, pending: true } });
  assert.deepEqual(f.lists, [1]);
});

test("geweigerd token: één keer vernieuwen, daarna is de toegang weg; 429 stopt de run", async () => {
  const f = fakeWahoo([]);
  const asked: (string | undefined)[] = [];
  const getToken = async (rejected?: string) => (asked.push(rejected), rejected ? "nieuw" : "oud");
  const once = (async (u: string, init: RequestInit) =>
    new Headers(init.headers).get("authorization") === "Bearer oud" ? new Response(null, { status: 401 }) : f.deps.fetchFn(u)) as typeof fetch;
  await syncWahoo(getToken, {}, { ...f.deps, fetchFn: once });
  assert.deepEqual(asked, [undefined, "oud"]);
  for (const [status, kind] of [[401, "auth"], [429, "rate_limit"]] as const) {
    const fetchFn = (async () => new Response(null, { status })) as typeof fetch;
    await assert.rejects(syncWahoo(getToken, {}, { ...f.deps, fetchFn }), (e: WahooError) => e.kind === kind);
  }
});

test("wanneer de cron een koppeling ophaalt", () => {
  const now = new Date("2026-12-22T12:00:00Z");
  assert.equal(wahooDue({ page: 2 }, "2026-12-22T11:59:00Z", now), true);
  assert.equal(wahooDue({ historyDone: true }, "2026-12-22T11:00:00Z", now), false);
  assert.equal(wahooDue({ historyDone: true }, "2026-12-22T06:00:00Z", now), true);
  assert.equal(wahooDue({ historyDone: true, pending: true }, "2026-12-22T11:00:00Z", now), true);
});

test("webhook: geheim moet kloppen, inhoud wordt een rit", async () => {
  const { workout_summary, ...w } = workout(7);
  const body = { event_type: "workout_summary", webhook_token: "s3", user: { id: 60462 }, workout_summary: { ...workout_summary, workout: w } };
  assert.deepEqual(await readWahooWebhook(body, "s3"), { userId: "60462", workout: workout(7) });
  assert.equal(await readWahooWebhook(body, "anders"), "ongeldig");
  assert.equal(await readWahooWebhook({ ...body, webhook_token: "" }, ""), "ongeldig");
  assert.equal(await readWahooWebhook(null, "s3"), "ongeldig");
  assert.equal(await readWahooWebhook({ ...body, event_type: "iets" }, "s3"), "negeren");
  assert.equal(await readWahooWebhook({ ...body, workout_summary: null }, "s3"), "negeren");
});
