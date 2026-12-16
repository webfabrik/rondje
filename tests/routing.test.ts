// Draai met: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  brouterUrl, buildRoute, climb, destination, gpxFilename, haversine, loopWaypoints,
  parseBrouter, routeLoop, routeVia, toGpx, type Fetcher, type LngLat,
} from "../src/lib/routing.ts";

const S: LngLat = [5.387, 52.156];

test("brouterUrl gebruikt profiel en lonlats", () => {
  const u = new URL(brouterUrl([S, [5.4, 52.17]], "road"));
  assert.equal(u.searchParams.get("profile"), "fastbike");
  assert.equal(u.searchParams.get("lonlats"), "5.387000,52.156000|5.400000,52.170000");
  assert.equal(u.searchParams.get("format"), "geojson");
});

test("destination en haversine kloppen met elkaar", () => {
  const p = destination(S, 5000, 90);
  assert.ok(Math.abs(haversine(S, p) - 5000) < 1);
  assert.ok(p[0] > S[0]);
});

test("loopWaypoints begint en eindigt op de start, punten op de cirkel", () => {
  const w = loopWaypoints(S, 20000, 0, 4, 1);
  assert.equal(w.length, 5);
  assert.deepEqual(w[0], S);
  assert.deepEqual(w[4], S);
  const radius = 20000 / (2 * Math.PI);
  const center = destination(S, radius, 0);
  for (const p of w) assert.ok(Math.abs(haversine(center, p) - radius) < 1);
  // Rechte lijnen langs de punten ≈ omtrek van een vierkant in de cirkel
  let d = 0;
  for (let i = 1; i < w.length; i++) d += haversine(w[i - 1], w[i]);
  assert.ok(Math.abs(d - 4 * Math.SQRT2 * radius) < 5);
});

test("climb negeert ruis onder de drempel", () => {
  assert.deepEqual(climb([0, 1, 0, 1, 0, 10, 20, 15, null, 5]), { gain: 20, loss: 15 });
});

test("buildRoute telt afstand op en slaat dubbele punten over", () => {
  const r = buildRoute([[5, 52, 1], [5, 52, 1], [5.01, 52, 2], [5.02, 52]], [S]);
  assert.equal(r.coords.length, 3);
  assert.equal(r.elevation_m[2], null);
  assert.ok(Math.abs(r.distance_m - 2 * haversine([5, 52], [5.01, 52])) < 0.01);
  assert.equal(r.distance_along_m[0], 0);
});

test("parseBrouter leest GeoJSON met hoogte", () => {
  const json = { type: "FeatureCollection", features: [{ geometry: { type: "LineString", coordinates: [[5, 52, 3], [5.001, 52.001, 8]] } }] };
  const r = parseBrouter(json, [S]);
  assert.equal(r.coords.length, 2);
  assert.equal(r.elevation_gain_m, 5);
  assert.throws(() => parseBrouter({ features: [] }, []));
});

// Nep-router: rechte lijnen tussen de punten, maal een omweg-factor.
function fakeRouter(detour: number): Fetcher & { calls: number } {
  const f = (async (url: string) => {
    f.calls++;
    const pts = new URL(url).searchParams.get("lonlats")!.split("|").map((s) => s.split(",").map(Number));
    // Omweg nabootsen door extra punten zijwaarts toe te voegen
    const coords: number[][] = [];
    for (let i = 0; i < pts.length; i++) {
      coords.push(pts[i]);
      if (i < pts.length - 1) {
        const a = pts[i] as LngLat, b = pts[i + 1] as LngLat;
        const seg = haversine(a, b);
        const mid: LngLat = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const off = (Math.sqrt(detour ** 2 - 1) * seg) / 2;
        coords.push(destination(mid, off, 0));
      }
    }
    const body = JSON.stringify({ features: [{ geometry: { type: "LineString", coordinates: coords } }] });
    return { ok: true, status: 200, text: async () => body };
  }) as Fetcher & { calls: number };
  f.calls = 0;
  return f;
}

test("routeLoop komt binnen 10% van de gevraagde afstand", async () => {
  for (const detour of [1.1, 1.6, 2.2]) {
    const f = fakeRouter(detour);
    const r = await routeLoop(S, 30000, "road", 45, f);
    assert.ok(Math.abs(r.distance_m / 30000 - 1) <= 0.1, `detour ${detour}: ${r.distance_m}`);
    assert.ok(f.calls <= 3);
  }
});

test("routeVia geeft een duidelijke fout bij een punt buiten het netwerk", async () => {
  const f: Fetcher = async () => ({ ok: false, status: 400, text: async () => "from-position not mapped in existing datafile" });
  await assert.rejects(routeVia([S, [5.4, 52.17]], "run", f), /te ver van een weg/);
});

test("toGpx maakt geldige GPX met hoogte", () => {
  const g = toGpx("Rondje <Leusden> & zo", [[5, 52], [5.1, 52.1]], [1, null]);
  assert.match(g, /<gpx version="1.1"/);
  assert.match(g, /<name>Rondje &lt;Leusden&gt; &amp; zo<\/name>/);
  assert.match(g, /<trkpt lat="52.000000" lon="5.000000"><ele>1.0<\/ele><\/trkpt>/);
  assert.match(g, /<trkpt lat="52.100000" lon="5.100000"><\/trkpt>/);
  assert.equal(gpxFilename("Rondje Leusden 40 km!"), "rondje-leusden-40-km.gpx");
});
