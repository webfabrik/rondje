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

// ---------- Valhalla ----------
import {
  buildValhallaLeg, classifyValhallaSurface, classifyValhallaWay, decodePolyline6, valhallaCosting, valhallaLegRouter,
} from "../src/lib/routers/valhalla.ts";

// Echt antwoord van valhalla1.openstreetmap.de (Amersfoort, 471 m, gravel-fiets).
const SHAPE = "wajnbB}axgIeL~GiAn@o@\\yNxHkEfB{DfAeDfA}GX{Fb@_IG{Ak@{Au@yA}@}HsG_DoCiBkBmBeCm@aA{@aBgCuF}AuEw@mCWwBbA_BhIkJzAqAjBk@|DqA@cQQ{l@NmF^_LfCcPnCcRIsDlA{@~DIlELlDnB";
const HEIGHTS = [3,4,5,5,6,7,7,7,8,8,9,9,9,9,8,8,8,7,7,7,7,7,7,7,7,7,7,7,7,8,8,8,9,9,8,8,8,8,8,8];

test("decodePolyline6 geeft [lng, lat] en klopt met de afstand van Valhalla", () => {
  const c = decodePolyline6(SHAPE);
  assert.equal(c.length, 40);
  assert.ok(Math.abs(c[0][0] - 5.387) < 0.001 && Math.abs(c[0][1] - 52.156) < 0.001);
  let d = 0;
  for (let i = 1; i < c.length; i++) d += haversine(c[i - 1], c[i]);
  assert.ok(Math.abs(d - 471) < 10, `afstand ${d}`);
});

test("valhallaCosting: fietssoort per profiel", () => {
  assert.deepEqual(valhallaCosting("run"), { costing: "pedestrian" });
  assert.equal((valhallaCosting("gravel").costing_options!.bicycle as { bicycle_type: string }).bicycle_type, "Cross");
  assert.equal((valhallaCosting("road").costing_options!.bicycle as { bicycle_type: string }).bicycle_type, "Road");
  assert.equal((valhallaCosting("mtb").costing_options!.bicycle as { bicycle_type: string }).bicycle_type, "Mountain");
});

test("ondergrond en wegtype van Valhalla", () => {
  assert.equal(classifyValhallaSurface("paved_smooth"), "asfalt");
  assert.equal(classifyValhallaSurface("gravel"), "halfverhard");
  assert.equal(classifyValhallaSurface("dirt"), "onverhard");
  assert.equal(classifyValhallaSurface(undefined), "onbekend");
  assert.equal(classifyValhallaWay("cycleway", "service_other"), "fietspad");
  assert.equal(classifyValhallaWay("road", "primary"), "druk");
  assert.equal(classifyValhallaWay("road", "residential"), "rustig");
  assert.equal(classifyValhallaWay("track", "service_other"), "pad");
  assert.equal(classifyValhallaWay("footway", "service_other"), "voetpad");
});

test("buildValhallaLeg zet hoogte en wegdelen per punt", () => {
  const coords = decodePolyline6(SHAPE);
  const leg = buildValhallaLeg(coords, HEIGHTS, [
    { begin_shape_index: 0, end_shape_index: 6, surface: "paved", use: "road", road_class: "residential" },
    { begin_shape_index: 6, end_shape_index: 39, surface: "gravel", use: "cycleway", road_class: "service_other" },
  ]);
  assert.equal(leg.ele[10], 9);
  assert.equal(leg.surface[0], "onbekend");
  assert.equal(leg.surface[6], "asfalt");
  assert.equal(leg.way[6], "rustig");
  assert.equal(leg.surface[7], "halfverhard");
  assert.equal(leg.way[39], "fietspad");
  const bare = buildValhallaLeg(coords, null, null);
  assert.equal(bare.ele[5], null);
  assert.equal(bare.surface[5], "onbekend");
});

const json = (o: unknown, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(o) });

test("valhallaLegRouter: route + hoogte + wegdelen", async () => {
  const urls: string[] = [];
  const r = valhallaLegRouter({
    fetcher: async (u) => {
      urls.push(u);
      if (u.includes("/route?")) return json({ trip: { legs: [{ shape: SHAPE }] } });
      if (u.includes("/height?")) return json({ height: HEIGHTS });
      return json({ edges: [{ begin_shape_index: 0, end_shape_index: 39, surface: "paved_smooth", use: "cycleway" }] });
    },
  });
  const leg = await r([5.387, 52.156], [5.3895, 52.157], "gravel");
  assert.equal(urls.length, 3);
  assert.match(decodeURIComponent(urls[0]), /"bicycle_type":"Cross"/);
  assert.equal(leg.coords.length, 40);
  assert.equal(leg.ele[39], 8);
  assert.equal(leg.surface[20], "asfalt");
  assert.equal(leg.way[20], "fietspad");
});

test("valhallaLegRouter: hoogte/wegdelen mislukt → toch een route", async () => {
  const r = valhallaLegRouter({
    fetcher: async (u) => (u.includes("/route?") ? json({ trip: { legs: [{ shape: SHAPE }] } }) : json({ error_code: 999, error: "x" }, 500)),
  });
  const leg = await r([5.387, 52.156], [5.3895, 52.157], "run");
  assert.equal(leg.coords.length, 40);
  assert.equal(leg.ele[3], null);
});

test("valhallaLegRouter: geen weg in de buurt → NoRouteError", async () => {
  const r171 = valhallaLegRouter({ fetcher: async () => json({ error_code: 171, error: "No suitable edges" }, 400) });
  await assert.rejects(r171([4, 52.5], [4.1, 52.5], "run"), NoRouteError);
  // Valhalla 'vindt' soms een veerbootlijn kilometers verderop
  const far = valhallaLegRouter({ fetcher: async () => json({ trip: { legs: [{ shape: SHAPE }] } }) });
  await assert.rejects(far([4, 52.5], [4.1, 52.5], "run"), NoRouteError);
});

test("valhallaLegRouter: overbelast (429) → gewone fout, zodat de terugval het overneemt", async () => {
  const r = valhallaLegRouter({ fetcher: async () => json({ error: "Too many requests" }, 429) });
  await assert.rejects(r([5.387, 52.156], [5.3895, 52.157], "road"), (e) => !(e instanceof NoRouteError));
});
