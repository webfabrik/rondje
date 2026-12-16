// Draai met: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { osrmUrl, parseOsrmLeg, osrmLegRouter } from "../src/lib/routers/osrm.ts";
import { fallbackLegRouter } from "../src/lib/routers/fallback.ts";
import { NoRouteError, straightLeg, type Leg, type LegRouter } from "../src/lib/route-editor.ts";
import { haversine, type LngLat } from "../src/lib/routing.ts";

const A: LngLat = [5.387, 52.156];
const B: LngLat = [5.41, 52.165];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("osrmUrl kiest voet voor hardlopen en fiets voor de rest, zonder extra parameters", () => {
  assert.match(osrmUrl(A, B, "run"), /\/routed-foot\/route\/v1\/driving\/5\.387000,52\.156000;5\.410000,52\.165000\?/);
  assert.match(osrmUrl(A, B, "gravel"), /\/routed-bike\//);
  assert.doesNotMatch(osrmUrl(A, B, "road"), /[?&]_=/);
});

test("parseOsrmLeg leest geometrie en afstand", () => {
  const leg = parseOsrmLeg({ code: "Ok", routes: [{ geometry: { coordinates: [A, B] } }] });
  assert.equal(leg.coords.length, 2);
  assert.equal(leg.ele[1], null);
  assert.equal(leg.surface[1], "onbekend");
  assert.equal(leg.distance_m, haversine(A, B));
});

test("parseOsrmLeg geeft NoRouteError als er geen weg is", () => {
  assert.throws(() => parseOsrmLeg({ code: "NoSegment" }), NoRouteError);
});

test("osrmLegRouter gebruikt de fetcher", async () => {
  let url = "";
  const r = osrmLegRouter(async (u) => {
    url = u;
    return { ok: true, status: 200, text: async () => JSON.stringify({ code: "Ok", routes: [{ geometry: { coordinates: [A, B] } }] }) };
  });
  const leg = await r(A, B, "run");
  assert.match(url, /routed-foot/);
  assert.equal(leg.coords.length, 2);
});

const tagged = (tag: string): Leg => ({ ...straightLeg(A, B, [1, 2]), mode: "route", source: "router", way: ["onbekend", tag as Leg["way"][number]] });
const slow = (ms: number, leg: Leg): LegRouter => async () => (await wait(ms), leg);
const failing = (e: Error, ms = 0): LegRouter => async () => (await wait(ms), Promise.reject(e));

test("fallback: precieze router op tijd → die wint", async () => {
  const r = fallbackLegRouter(slow(10, tagged("fietspad")), slow(1, tagged("weg")), { afterMs: 50 });
  assert.equal((await r(A, B, "road")).way[1], "fietspad");
});

test("fallback: precieze router te traag → snelle wint, daarna upgrade", async () => {
  const upgrades: Leg[] = [];
  const r = fallbackLegRouter(slow(80, tagged("fietspad")), slow(1, tagged("weg")), {
    afterMs: 20,
    onUpgrade: (_a, _b, _p, leg) => upgrades.push(leg),
  });
  assert.equal((await r(A, B, "road")).way[1], "weg");
  await wait(100);
  assert.equal(upgrades.length, 1);
  assert.equal(upgrades[0].way[1], "fietspad");
});

test("fallback: precieze router faalt → meteen de snelle", async () => {
  const t = Date.now();
  const r = fallbackLegRouter(failing(new Error("overbelast")), slow(1, tagged("weg")), { afterMs: 1000 });
  assert.equal((await r(A, B, "road")).way[1], "weg");
  assert.ok(Date.now() - t < 500);
});

test("fallback: geen weg in de buurt → fout, niet de snelle", async () => {
  const r = fallbackLegRouter(failing(new NoRouteError("geen weg")), slow(1, tagged("weg")), { afterMs: 1000 });
  await assert.rejects(r(A, B, "road"), NoRouteError);
});
