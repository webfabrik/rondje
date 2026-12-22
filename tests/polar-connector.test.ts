import { test } from "node:test";
import assert from "node:assert/strict";
import { Encoder, Profile } from "@garmin/fitsdk";
import {
  deregisterPolarUser,
  exchangePolarCode,
  isoDurationSeconds,
  polarAuthorizeUrl,
  polarConnector,
  PolarError,
  polarSport,
  polarStart,
  POLAR_MAX_PER_RUN,
  registerPolarUser,
} from "../supabase/functions/_shared/polar.ts";
import { connectMessage, connectResultCode, oauthSource } from "../src/lib/oauth-connect.ts";

const creds = { clientId: "id", clientSecret: "geheim", redirectUri: "https://rondje.example/koppelen/polar" };
const m = (o: object) => o as never;

function makeFit(start: Date): Uint8Array {
  const enc = new Encoder();
  enc.onMesg(Profile.MesgNum.FILE_ID, m({ type: "activity", manufacturer: "polarElectro", product: 0, timeCreated: start }));
  enc.onMesg(Profile.MesgNum.RECORD, m({ timestamp: start, distance: 0, heartRate: 120 }));
  enc.onMesg(Profile.MesgNum.RECORD, m({ timestamp: new Date(start.getTime() + 1000), distance: 3, heartRate: 121 }));
  enc.onMesg(Profile.MesgNum.SESSION, m({
    timestamp: new Date(start.getTime() + 2000), startTime: start, sport: "running", subSport: "generic",
    totalElapsedTime: 2, totalTimerTime: 2, totalDistance: 3,
  }));
  return enc.close();
}

const exercise = (id: string, extra: object = {}) => ({
  id,
  start_time: "2026-12-20T09:00:00",
  start_time_utc_offset: 60,
  duration: "PT1H0M30S",
  distance: 10000,
  heart_rate: { average: 140, maximum: 170 },
  sport: "RUNNING",
  detailed_sport_info: "TRAIL_RUNNING",
  ...extra,
});

/** Nep-Polar: lijst van trainingen plus een antwoord per .FIT-download. */
function fakePolar(list: object[], fit: (id: string) => Response) {
  const calls: string[] = [];
  const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer tok");
    if (url.endsWith("/v3/exercises")) return Response.json(list);
    return fit(url.match(/exercises\/(.+)\/fit$/)![1]);
  }) as typeof fetch;
  return { fetchFn, calls };
}
const deps = (fetchFn: typeof fetch) => ({ fetchFn, isKnown: async () => new Set<string>(), existsElsewhere: async () => false });

test("toestemmingsadres bevat client, terugkeeradres en state", () => {
  const u = new URL(polarAuthorizeUrl(creds, "abc"));
  assert.equal(u.origin + u.pathname, "https://flow.polar.com/oauth2/authorization");
  assert.deepEqual(Object.fromEntries(u.searchParams), {
    response_type: "code", client_id: "id", redirect_uri: creds.redirectUri, state: "abc",
  });
});

test("code inwisselen geeft token, gebruiker en verloopdatum", async () => {
  const now = new Date("2026-12-22T00:00:00Z");
  const fetchFn = (async (_u: unknown, init?: RequestInit) => {
    assert.equal(new Headers(init?.headers).get("authorization"), `Basic ${btoa("id:geheim")}`);
    assert.equal(new URLSearchParams(String(init?.body)).get("code"), "c1");
    return Response.json({ access_token: "tok", x_user_id: 42, expires_in: 60 });
  }) as typeof fetch;
  assert.deepEqual(await exchangePolarCode("c1", creds, fetchFn, now), {
    token: "tok", userId: "42", expiresAt: new Date("2026-12-22T00:01:00Z"),
  });
});

test("geweigerde code lekt het antwoord van Polar niet", async () => {
  const fetchFn = (async () => new Response("geheim antwoord", { status: 400 })) as typeof fetch;
  await assert.rejects(exchangePolarCode("c1", creds, fetchFn), (e: PolarError) => !e.detail.includes("geheim"));
});

test("registreren mag al gebeurd zijn, opzeggen mag al weg zijn", async () => {
  const status = (s: number) => (async () => new Response(null, { status: s })) as typeof fetch;
  await registerPolarUser("tok", "u1", status(409));
  await assert.rejects(registerPolarUser("tok", "u1", status(403)));
  await deregisterPolarUser("tok", "42", status(404));
  await assert.rejects(deregisterPolarUser("tok", "42", status(500)));
});

test("starttijd: lokale tijd plus offset wordt UTC", () => {
  assert.equal(polarStart({ id: "a", start_time: "2026-12-20T09:00:00", start_time_utc_offset: 60 })?.toISOString(), "2026-12-20T08:00:00.000Z");
  assert.equal(polarStart({ id: "a", start_time: "2026-12-20T09:00:00Z", start_time_utc_offset: 60 })?.toISOString(), "2026-12-20T09:00:00.000Z");
  assert.equal(polarStart({ id: "a" }), null);
});

test("duur en sport", () => {
  assert.equal(isoDurationSeconds("PT2H44M"), 9840);
  assert.equal(isoDurationSeconds("PT90.6S"), 91);
  assert.equal(isoDurationSeconds("onzin"), undefined);
  assert.deepEqual(polarSport({ id: "a", sport: "RUNNING" }), { sport: "run", subSport: undefined });
  assert.deepEqual(polarSport({ id: "a", sport: "OTHER", detailed_sport_info: "MOUNTAIN_BIKING" }), { sport: "ride", subSport: "mountain_biking" });
  assert.equal(polarSport({ id: "a", sport: "SWIMMING" })?.sport, "swim");
  assert.equal(polarSport({ id: "a", detailed_sport_info: "YOGA" })?.sport, "other");
});

test("haalt alleen onbekende trainingen op en slaat dubbele uit andere bronnen over", async () => {
  const start = new Date("2026-12-20T08:00:00Z");
  const p = fakePolar(
    [exercise("nieuw"), exercise("bekend"), exercise("dubbel", { start_time: "2026-12-19T09:00:00" })],
    () => new Response(makeFit(start) as BodyInit),
  );
  const r = await polarConnector({
    fetchFn: p.fetchFn,
    isKnown: async (ids) => new Set(ids.filter((i) => i === "bekend")),
    existsElsewhere: async (s) => s.toISOString().startsWith("2026-12-19"),
  }).fetchNew("tok", {});
  assert.deepEqual(r.activities.map((a) => a.sourceId), ["nieuw"]);
  assert.equal(r.activities[0].subSport, "trail_running");
  assert.equal(r.activities[0].startTime.toISOString(), start.toISOString());
  assert.equal(r.activities[0].rawFile?.format, "fit");
  assert.equal(p.calls.length, 2);
});

test("zonder bruikbaar .FIT blijft de samenvatting over (ook met koppeltekens in de namen)", async () => {
  const p = fakePolar(
    [{ id: "x", "start-time": "2026-12-20T09:00:00", "start-time-utc-offset": 60, duration: "PT10M", "heart-rate": { average: 100 }, distance: 1200, sport: "WALKING" }],
    () => new Response(null, { status: 404 }),
  );
  const [a] = (await polarConnector(deps(p.fetchFn)).fetchNew("tok", {})).activities;
  assert.equal(a.sport, "walk");
  assert.equal(a.movingTimeS, 600);
  assert.equal(a.avgSpeedMps, 2);
  assert.equal(a.avgHeartRate, 100);
  assert.equal(a.extra?.summaryOnly, true);
});

test("rate limit of ingetrokken toegang stopt de run", async () => {
  for (const [status, kind] of [[429, "rate_limit"], [401, "auth"], [503, "source_down"]] as const) {
    const p = fakePolar([exercise("x")], () => new Response(null, { status }));
    await assert.rejects(polarConnector(deps(p.fetchFn)).fetchNew("tok", {}), (e: PolarError) => e.kind === kind);
  }
});

test("lege lijst (204) en maximum per run", async () => {
  const empty = (async () => new Response(null, { status: 204 })) as typeof fetch;
  assert.deepEqual((await polarConnector(deps(empty)).fetchNew("tok", {})).activities, []);
  const many = fakePolar(Array.from({ length: 20 }, (_, i) => exercise(`e${i}`)), () => new Response(null, { status: 404 }));
  assert.equal((await polarConnector(deps(many.fetchFn)).fetchNew("tok", {})).activities.length, POLAR_MAX_PER_RUN);
});

test("uitkomst in de URL: alleen bekende codes", () => {
  assert.equal(connectResultCode(null), "gekoppeld");
  assert.equal(connectResultCode("bezet"), "bezet");
  assert.equal(connectResultCode("gekoppeld"), "mislukt");
  assert.equal(connectResultCode("constructor"), "mislukt");
  assert.equal(connectResultCode("iets anders"), "mislukt");
  assert.equal(connectMessage(oauthSource("polar")!, "constructor"), null);
  assert.equal(connectMessage(oauthSource("polar")!, "gekoppeld")?.ok, true);
});
