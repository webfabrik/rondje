// Draai met: npm test  (Node 22, type-stripping)
import { test } from "node:test";
import assert from "node:assert/strict";
import { Encoder, Profile } from "@garmin/fitsdk";
import { zipSync } from "fflate";
import { parseFit, routeEwkt } from "../supabase/functions/_shared/fit.ts";
import { garminConnector, extractFit } from "../supabase/functions/_shared/garmin.ts";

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
