// Draai met: npm test  (Node 22, type-stripping)
import { test } from "node:test";
import assert from "node:assert/strict";
import { Encoder, Profile } from "@garmin/fitsdk";
import { zipSync } from "fflate";
import { parseFit, routeEwkt } from "../supabase/functions/_shared/fit.ts";
import {
  garminConnector,
  extractFit,
  obtainBearerToken,
  tokenExpiry,
  classifyStatus,
  GarminError,
  garminBackfill,
  summaryStart,
  summaryActivity,
  garminExtra,
  type TokenStore,
} from "../supabase/functions/_shared/garmin.ts";

// Testberichten zijn losse objecten; de SDK-types zijn strenger dan nodig.
const m = (o: object) => o as never;
const DEG_TO_SEMI = 2 ** 31 / 180;

function makeFit(start: Date, sport = "running"): Uint8Array {
  const enc = new Encoder();
  enc.onMesg(Profile.MesgNum.FILE_ID, m({ type: "activity", manufacturer: "garmin", product: 0, timeCreated: start }));
  for (let i = 0; i < 60; i++) {
    enc.onMesg(Profile.MesgNum.RECORD, m({
      timestamp: new Date(start.getTime() + i * 1000),
      positionLat: Math.round((52.09 + i * 0.0001) * DEG_TO_SEMI),
      positionLong: Math.round((5.12 + i * 0.0001) * DEG_TO_SEMI),
      distance: i * 3,
      enhancedSpeed: 3,
      heartRate: 140 + (i % 10),
      cadence: 85,
      enhancedAltitude: 10,
    }));
  }
  enc.onMesg(Profile.MesgNum.SESSION, m({
    timestamp: new Date(start.getTime() + 60000),
    startTime: start,
    sport,
    subSport: "generic",
    totalElapsedTime: 60,
    totalTimerTime: 59,
    totalDistance: 177,
    avgHeartRate: 145,
    maxHeartRate: 149,
    avgCadence: 85,
    enhancedAvgSpeed: 3,
    totalCalories: 12,
    totalAscent: 0,
  }));
  return enc.close();
}

test("parseFit leest samenvatting en tijdreeksen", () => {
  const start = new Date("2026-12-10T07:00:00Z");
  const p = parseFit(makeFit(start));
  assert.equal(p.sport, "run");
  assert.equal(p.startTime.toISOString(), start.toISOString());
  assert.equal(p.distanceM, 177);
  assert.equal(p.avgHeartRate, 145);
  assert.equal(p.avgCadence, 170); // stappen per minuut
  assert.equal(p.streams!.timeS.length, 60);
  assert.ok(Math.abs(p.streams!.lat![0] - 52.09) < 1e-5);
  assert.ok(routeEwkt(p.streams!)!.startsWith("SRID=4326;LINESTRING(5.12 52.09,"));
});

test("extractFit haalt .FIT uit Garmin-zip", () => {
  const fit = makeFit(new Date());
  const zip = zipSync({ "123_ACTIVITY.fit": fit });
  assert.deepEqual(extractFit(zip), fit);
  assert.deepEqual(extractFit(fit), fit);
});

test("connector haalt alleen nieuwe activiteiten op", async () => {
  const fits: Record<string, Uint8Array> = {
    "1": makeFit(new Date("2026-12-14T07:00:00Z")),
    "2": makeFit(new Date("2026-12-15T07:00:00Z"), "cycling"),
  };
  const calls: string[] = [];
  const fetchFn = (async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push(url.pathname);
    const auth = new Headers(init?.headers).get("Authorization");
    if (url.pathname.includes("/token")) {
      assert.equal(auth, "ApiKey test-key-123");
      return new Response("jwt.token.here");
    }
    assert.equal(auth, "Bearer jwt.token.here");
    if (url.pathname.endsWith("/search/activities")) {
      return Response.json([
        { activityId: 2, activityName: "Rondje gravel", startTimeGMT: "2026-12-15 07:00:00", activityType: { typeKey: "gravel_cycling" } },
        { activityId: 1, activityName: "Ochtendloop", startTimeGMT: "2026-12-14 07:00:00", activityType: { typeKey: "running" } },
        { activityId: 0, activityName: "Oud", startTimeGMT: "2026-12-13 07:00:00", activityType: { typeKey: "running" } },
      ]);
    }
    const id = url.pathname.split("/").pop()!;
    return new Response(zipSync({ [`${id}_ACTIVITY.fit`]: fits[id] }));
  }) as typeof fetch;

  const c = garminConnector({ isKnown: async () => new Set(["0"]), fetchFn, now: () => new Date("2026-12-16T12:00:00Z") });
  const r = await c.fetchNew("test-key-123", {});
  assert.deepEqual(r.activities.map((a) => a.sourceId), ["1", "2"]);
  assert.equal(r.activities[1].sport, "ride");
  assert.equal(r.activities[1].subSport, "gravel_cycling");
  assert.equal(r.activities[0].name, "Ochtendloop");
  assert.equal(r.nextCursor.lastStart, "2026-12-15T07:00:00.000Z");
  assert.ok(!calls.includes("/download-service/files/activity/0"));
});

// ---------- Token en fouten ----------

/** Nep-JWT met een `exp` (seconden sinds epoch). */
const fakeJwt = (exp: number) =>
  ["e30", Buffer.from(JSON.stringify({ exp })).toString("base64url"), "sig"].join(".");

function memoryStore(initial?: { token: string; expiresAt: Date }) {
  let value = initial ?? null;
  const store: TokenStore & { value: () => typeof value } = {
    get: async () => value,
    save: async (token, expiresAt) => {
      value = { token, expiresAt };
    },
    clear: async () => {
      value = null;
    },
    value: () => value,
  };
  return store;
}

test("classifyStatus deelt Garmin-statussen in", () => {
  assert.equal(classifyStatus(401), "auth");
  assert.equal(classifyStatus(403), "auth");
  assert.equal(classifyStatus(429), "rate_limit");
  assert.equal(classifyStatus(500), "garmin_down");
  assert.equal(classifyStatus(503), "garmin_down");
  assert.equal(classifyStatus(404), "other");
});

test("tokenExpiry leest exp uit het token", () => {
  assert.equal(tokenExpiry(fakeJwt(1_800_000_000))?.toISOString(), new Date(1_800_000_000_000).toISOString());
  assert.equal(tokenExpiry("geen-jwt"), null);
});

test("token-aanvraag: bij 500 één keer opnieuw, daarna begrijpelijke fout zonder sleutel", async () => {
  let calls = 0;
  const fetchFn = (async () => {
    calls++;
    return new Response("Internal error", { status: 500 });
  }) as unknown as typeof fetch;
  await assert.rejects(obtainBearerToken("geheime-sleutel-123", fetchFn, { retryDelayMs: 0 }), (e: unknown) => {
    assert.ok(e instanceof GarminError);
    assert.equal(e.kind, "garmin_down");
    assert.equal(e.stage, "token");
    assert.match(e.message, /serverfout \(500\)/);
    assert.match(e.message, /Instellingen/);
    assert.ok(!e.detail.includes("geheime-sleutel"));
    return true;
  });
  assert.equal(calls, 2);
});

test("token-aanvraag: tweede poging na 500 mag slagen", async () => {
  let calls = 0;
  const fetchFn = (async () => (++calls === 1 ? new Response("", { status: 502 }) : new Response("abc.def.ghi"))) as unknown as typeof fetch;
  assert.equal(await obtainBearerToken("k", fetchFn, { retryDelayMs: 0 }), "abc.def.ghi");
});

test("token-aanvraag: 401 is een sleutelprobleem en wordt niet herhaald", async () => {
  let calls = 0;
  const fetchFn = (async () => {
    calls++;
    return new Response("", { status: 401 });
  }) as unknown as typeof fetch;
  await assert.rejects(obtainBearerToken("k", fetchFn, { retryDelayMs: 0 }), (e: unknown) => e instanceof GarminError && e.kind === "auth");
  assert.equal(calls, 1);
});

function listFetch(validTokens: string[], issue: () => string, log: string[]) {
  return (async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    log.push(url.pathname.includes("/token") ? "token" : "data");
    if (url.pathname.includes("/token")) return new Response(issue());
    const auth = new Headers(init?.headers).get("Authorization")!.replace("Bearer ", "");
    if (!validTokens.includes(auth)) return new Response("", { status: 401 });
    return Response.json([]);
  }) as typeof fetch;
}

test("connector hergebruikt een bewaard token dat nog lang geldig is", async () => {
  const now = new Date("2026-12-16T12:00:00Z");
  const cached = fakeJwt(now.getTime() / 1000 + 6 * 3600);
  const log: string[] = [];
  const store = memoryStore({ token: cached, expiresAt: new Date(now.getTime() + 6 * 3600_000) });
  const c = garminConnector({ isKnown: async () => new Set(), fetchFn: listFetch([cached], () => "x", log), now: () => now, tokenStore: store });
  await c.fetchNew("k", {});
  assert.deepEqual(log, ["data"]);
});

test("connector vraagt nieuw token als het bewaarde bijna verloopt, en bewaart het", async () => {
  const now = new Date("2026-12-16T12:00:00Z");
  const fresh = fakeJwt(now.getTime() / 1000 + 24 * 3600);
  const log: string[] = [];
  const store = memoryStore({ token: "oud", expiresAt: new Date(now.getTime() + 10 * 60_000) });
  const c = garminConnector({ isKnown: async () => new Set(), fetchFn: listFetch([fresh], () => fresh, log), now: () => now, tokenStore: store });
  await c.fetchNew("k", {});
  assert.deepEqual(log, ["token", "data"]);
  assert.equal(store.value()?.token, fresh);
});

test("connector vernieuwt token als het bewaarde onverwacht geweigerd wordt", async () => {
  const now = new Date("2026-12-16T12:00:00Z");
  const fresh = fakeJwt(now.getTime() / 1000 + 24 * 3600);
  const log: string[] = [];
  const store = memoryStore({ token: "ingetrokken", expiresAt: new Date(now.getTime() + 6 * 3600_000) });
  const c = garminConnector({ isKnown: async () => new Set(), fetchFn: listFetch([fresh], () => fresh, log), now: () => now, tokenStore: store });
  await c.fetchNew("k", {});
  assert.deepEqual(log, ["data", "token", "data"]);
  assert.equal(store.value()?.token, fresh);
});

// ---------- Backfill (volledige geschiedenis) ----------

/** Nep-Garmin met `n` activiteiten, één per dag terug vanaf 2026-09-20, nieuwste eerst (zoals Garmin). */
function historyFetch(
  n: number,
  log: { lists: URLSearchParams[]; downloads: string[] },
  download?: (id: string) => Response | undefined,
) {
  const all = Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(2026, 8, 20 - i, 7));
    return { activityId: 1000 + i, startTimeGMT: d.toISOString().slice(0, 19).replace("T", " "), activityType: { typeKey: "running" } };
  });
  return (async (input: string | URL) => {
    const url = new URL(String(input));
    if (url.pathname.includes("/token")) return new Response("abc.def.ghi");
    if (url.pathname.endsWith("/search/activities")) {
      log.lists.push(url.searchParams);
      const end = url.searchParams.get("endDate")!;
      const start = Number(url.searchParams.get("start"));
      const limit = Number(url.searchParams.get("limit"));
      const rows = all.filter((a) => a.startTimeGMT.slice(0, 10) <= end);
      return Response.json(rows.slice(start, start + limit));
    }
    const id = url.pathname.split("/").pop()!;
    log.downloads.push(id);
    const custom = download?.(id);
    if (custom) return custom;
    const a = all.find((x) => String(x.activityId) === id)!;
    return new Response(zipSync({ [`${id}_ACTIVITY.fit`]: makeFit(summaryStart(a as never)!) }));
  }) as typeof fetch;
}

test("summaryStart leest Garmins starttijd als UTC", () => {
  assert.equal(summaryStart({ activityId: 1, startTimeGMT: "2026-12-14 07:00:00" })?.toISOString(), "2026-12-14T07:00:00.000Z");
  assert.equal(summaryStart({ activityId: 1 }), null);
});

test("backfill haalt oudere activiteiten in batches op, zonder .FIT te bewaren", async () => {
  const log = { lists: [] as URLSearchParams[], downloads: [] as string[] };
  const fetchFn = historyFetch(40, log);
  const known = new Set<string>(["1000"]); // nieuwste is al binnen
  const isKnown = async (ids: string[]) => new Set(ids.filter((id) => known.has(id)));
  let before = new Date("2026-09-20T07:00:00Z");
  let total = 0;
  let done = false;
  let runs = 0;
  while (!done && runs < 10) {
    const r = await garminBackfill("k", before, { isKnown, fetchFn }, 15);
    for (const a of r.activities) {
      assert.equal(a.rawFile, undefined);
      assert.ok(a.startTime <= before);
      known.add(a.sourceId);
    }
    assert.ok(r.before <= before);
    total += r.activities.length;
    before = r.before;
    done = r.done;
    runs++;
  }
  assert.equal(total, 39);
  assert.equal(runs, 3);
  assert.equal(new Set(log.downloads).size, log.downloads.length, "niets dubbel gedownload");
  assert.equal(before.toISOString(), "2026-08-12T07:00:00.000Z");
});

test("backfill zonder oudere activiteiten is meteen klaar", async () => {
  const log = { lists: [] as URLSearchParams[], downloads: [] as string[] };
  const r = await garminBackfill("k", new Date("2020-01-01T00:00:00Z"), { isKnown: async () => new Set(), fetchFn: historyFetch(5, log) });
  assert.equal(r.activities.length, 0);
  assert.equal(r.done, true);
});

// ---------- Activiteiten zonder .FIT ----------

test("summaryActivity maakt een activiteit uit Garmins samenvatting", () => {
  const a = summaryActivity({
    activityId: 42,
    activityName: "Handmatige rit",
    startTimeGMT: "2025-03-09 10:34:03",
    activityType: { typeKey: "road_biking" },
    distance: 40681.6,
    duration: 5400.5,
    movingDuration: 5300,
    elevationGain: 120,
    averageSpeed: 7.5,
    averageHR: 138,
    averageBikingCadenceInRevPerMinute: 85,
    calories: 900,
  });
  assert.ok(a);
  assert.equal(a.sport, "ride");
  assert.equal(a.sourceId, "42");
  assert.equal(a.startTime.toISOString(), "2025-03-09T10:34:03.000Z");
  assert.equal(a.distanceM, 40681.6);
  assert.equal(a.elapsedTimeS, 5400.5);
  assert.equal(a.movingTimeS, 5300);
  assert.equal(a.avgCadence, 85);
  assert.equal(a.streams, undefined);
  assert.equal(a.rawFile, undefined);
  assert.equal(summaryActivity({ activityId: 1 }), null);
});

test("backfill loopt door als een activiteit geen .FIT heeft", async () => {
  const log = { lists: [] as URLSearchParams[], downloads: [] as string[] };
  // 1003 = handmatige activiteit: zip zonder .fit. 1005 = Garmin geeft 404.
  const fetchFn = historyFetch(10, log, (id) =>
    id === "1003" ? new Response(zipSync({ "1003.gpx": new Uint8Array([1, 2, 3]) }))
    : id === "1005" ? new Response("", { status: 404 })
    : undefined);
  const r = await garminBackfill("k", new Date("2026-09-20T07:00:00Z"), { isKnown: async () => new Set(), fetchFn }, 15);
  assert.equal(r.activities.length, 10);
  assert.equal(r.done, true);
  const manual = r.activities.find((a) => a.sourceId === "1003")!;
  assert.equal(manual.streams, undefined);
  assert.equal(manual.sport, "run");
  assert.ok(r.activities.find((a) => a.sourceId === "1004")!.streams);
});

test("gewone sync loopt door als een activiteit geen .FIT heeft, maar stopt bij een rate limit", async () => {
  const now = new Date("2026-09-21T12:00:00Z");
  const log = { lists: [] as URLSearchParams[], downloads: [] as string[] };
  const noFit = historyFetch(3, log, (id) => (id === "1001" ? new Response(zipSync({ "x.tcx": new Uint8Array([1]) })) : undefined));
  const c = garminConnector({ isKnown: async () => new Set(), fetchFn: noFit, now: () => now });
  const r = await c.fetchNew("k", { lastStart: "2026-09-17T07:00:00.000Z" });
  assert.deepEqual(r.activities.map((a) => a.sourceId).sort(), ["1000", "1001", "1002"]);
  assert.equal(r.nextCursor.lastStart, "2026-09-20T07:00:00.000Z");

  const limited = historyFetch(3, log, (id) => (id === "1001" ? new Response("", { status: 429 }) : undefined));
  const c2 = garminConnector({ isKnown: async () => new Set(), fetchFn: limited, now: () => now });
  await assert.rejects(c2.fetchNew("k", { lastStart: "2026-09-17T07:00:00.000Z" }), (e) => e instanceof GarminError && e.kind === "rate_limit");
});

test("garminExtra neemt wedstrijd en favoriet mee", () => {
  assert.deepEqual(garminExtra({ activityId: 1, activityType: { typeKey: "road_biking" } }), { garminTypeKey: "road_biking" });
  assert.deepEqual(
    garminExtra({ activityId: 2, activityType: { typeKey: "running" }, eventType: { typeKey: "race" }, favorite: true }),
    { garminTypeKey: "running", garminEventType: "race", garminFavorite: true },
  );
  assert.deepEqual(garminExtra({ activityId: 3, eventType: { typeKey: "uncategorized" }, favorite: false }), { garminTypeKey: undefined });
});
