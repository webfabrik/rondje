// Draai met: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_STATE, LegCache, addPoint, backToStart, breakdown, brouterLegRouter, classifySurface, classifyWay,
  commit, endAt, fillFromCache, setLegMode, startAt, fromSaved, generateLoop, gradients, insertPoint, mergeLegs, movePoint, nearestDistance,
  newHistory, outAndBack, parseBrouterLeg, parseGpx, pointAt, redo, removePoint, reverseRoute, simplify,
  splitTrack, straightLeg, toSaved, undo, type EditorState, type Leg, type LegRouter,
} from "../src/lib/route-editor.ts";
import { haversine, type LngLat } from "../src/lib/routing.ts";

const A: LngLat = [5.38, 52.15];
const B: LngLat = [5.39, 52.15];
const C: LngLat = [5.39, 52.16];
const D: LngLat = [5.38, 52.16];

/** Nep-router: rechte lijn met een tussenpunt, hoogte oplopend, alles fietspad op asfalt. */
const fakeRouter: LegRouter = async (a, b) => {
  const mid: LngLat = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return {
    mode: "route",
    source: "router",
    coords: [a, mid, b],
    ele: [0, 5, 10],
    surface: ["onbekend", "asfalt", "asfalt"],
    way: ["onbekend", "fietspad", "fietspad"],
    distance_m: haversine(a, mid) + haversine(mid, b),
  };
};

async function filled(s: EditorState, cache = new LegCache(fakeRouter)): Promise<EditorState> {
  const legs = await Promise.all(s.points.slice(0, -1).map((a, i) => s.legs[i] ?? cache.get(a, s.points[i + 1], s.modes[i], "road")));
  return { ...s, legs };
}

test("punten toevoegen, invoegen, verplaatsen en verwijderen houden stukken op één lijn", () => {
  let s = addPoint(EMPTY_STATE, A, "route");
  s = addPoint(s, C, "route");
  assert.equal(s.legs.length, 1);
  s = { ...s, legs: [straightLeg(A, C)] };
  s = insertPoint(s, 0, B);
  assert.deepEqual(s.points, [A, B, C]);
  assert.deepEqual(s.legs, [null, null]);
  assert.equal(s.modes.length, 2);
  const withLegs = { ...s, legs: [straightLeg(A, B), straightLeg(B, C)] };
  const moved = movePoint(withLegs, 2, D);
  assert.notEqual(moved.legs[0], null);
  assert.equal(moved.legs[1], null);
  const removed = removePoint(withLegs, 1);
  assert.deepEqual(removed.points, [A, C]);
  assert.deepEqual(removed.legs, [null]);
  assert.deepEqual(removePoint(withLegs, 0).points, [B, C]);
  assert.deepEqual(removePoint(withLegs, 2).points, [A, B]);
});

test("heen en terug, terug naar start en omdraaien", async () => {
  const s = await filled(addPoint(addPoint(addPoint(EMPTY_STATE, A, "route"), B, "route"), C, "straight"));
  const ob = outAndBack(s);
  assert.deepEqual(ob.points, [A, B, C, B, A]);
  assert.deepEqual(ob.modes, ["route", "straight", "straight", "route"]);
  const m = mergeLegs(ob)!;
  assert.ok(m.complete);
  assert.deepEqual(m.coords[m.coords.length - 1], A);
  assert.ok(Math.abs(m.distance_m - 2 * mergeLegs(s)!.distance_m) < 0.01);
  const bs = backToStart(s, "route");
  assert.deepEqual(bs.points, [A, B, C, A]);
  const rv = reverseRoute(s);
  assert.deepEqual(rv.points, [C, B, A]);
  // Ondergrond verschuift mee: eerste lijnstuk van het omgedraaide fietsstuk is nog asfalt
  assert.equal(rv.legs[1]!.surface[1], "asfalt");
  assert.deepEqual(rv.legs[1]!.ele, [10, 5, 0]);
});

test("ongedaan maken en opnieuw", () => {
  let h = newHistory();
  h = commit(h, addPoint(h.present, A, "route"));
  h = commit(h, addPoint(h.present, B, "route"));
  assert.equal(h.present.points.length, 2);
  h = undo(h);
  assert.equal(h.present.points.length, 1);
  h = redo(h);
  assert.equal(h.present.points.length, 2);
  h = undo(undo(undo(h)));
  assert.equal(h.present.points.length, 0);
});

test("cache: zelfde stuk wordt maar één keer berekend", async () => {
  let calls = 0;
  const cache = new LegCache(async (a, b, p) => {
    calls++;
    return fakeRouter(a, b, p);
  });
  await Promise.all([cache.get(A, B, "route", "road"), cache.get(A, B, "route", "road")]);
  await cache.get(A, B, "route", "road");
  assert.equal(calls, 1);
  await cache.get(A, B, "route", "run");
  assert.equal(calls, 2);
  const s: EditorState = { points: [A, B], modes: ["route"], legs: [null] };
  assert.ok(fillFromCache(s, cache, "road")[0]);
  assert.equal(cache.peek(A, B, "straight", "road")?.mode, "straight");
});

test("mergeLegs, breakdown, pointAt en nearestDistance", async () => {
  const s = await filled({ points: [A, B, C], modes: ["route", "straight"], legs: [null, null] });
  const m = mergeLegs(s)!;
  assert.equal(m.coords.length, 4); // A, mid, B, C
  assert.deepEqual(m.idx, [0, 2, 3]);
  const surf = breakdown(m, "surface");
  assert.deepEqual(surf.map((x) => x.key).sort(), ["asfalt", "onbekend"]);
  assert.ok(Math.abs(surf.find((x) => x.key === "asfalt")!.m - m.dist[2]) < 0.01);
  assert.ok(Math.abs(surf.reduce((a, x) => a + x.pct, 0) - 100) < 0.01);
  const half = pointAt(m, m.dist[2] / 2);
  assert.ok(Math.abs(half.p[0] - (A[0] + B[0]) / 2) < 1e-4);
  assert.ok(Math.abs(nearestDistance(m, [5.385, 52.1501]).d - m.dist[1]) < 20);
  const g = gradients(m.dist, m.ele);
  assert.ok(g[2]! > 0);
});

test("BRouter-antwoord: ondergrond en wegtype per punt", () => {
  const json = {
    features: [
      {
        geometry: { type: "LineString", coordinates: [[5.0, 52.0, 1], [5.001, 52.0, 2], [5.002, 52.0, 3], [5.003, 52.0, 4]] },
        properties: {
          messages: [
            ["Longitude", "Latitude", "Elevation", "Distance", "CostPerKm", "ElevCost", "TurnCost", "NodeCost", "InitialCost", "WayTags"],
            ["5001000", "52000000", "2", "68", "", "", "", "", "", "highway=cycleway surface=asphalt"],
            ["5003000", "52000000", "4", "137", "", "", "", "", "", "highway=track tracktype=grade3"],
          ],
        },
      },
    ],
  };
  const leg = parseBrouterLeg(json);
  assert.deepEqual(leg.surface, ["onbekend", "asfalt", "halfverhard", "halfverhard"]);
  assert.deepEqual(leg.way, ["onbekend", "fietspad", "pad", "pad"]);
  assert.deepEqual(leg.ele, [1, 2, 3, 4]);
});

test("classificatie van OSM-tags", () => {
  assert.equal(classifySurface({ surface: "paving_stones" }), "verhard");
  assert.equal(classifySurface({ surface: "sand" }), "onverhard");
  assert.equal(classifySurface({ highway: "residential" }), "asfalt");
  assert.equal(classifySurface({ highway: "path" }), "onbekend");
  assert.equal(classifyWay({ highway: "path", bicycle: "designated" }), "fietspad");
  assert.equal(classifyWay({ highway: "primary" }), "druk");
});

test("router-fout 'not mapped' geeft een duidelijke melding", async () => {
  const r = brouterLegRouter(async () => ({ ok: false, status: 400, text: async () => "from-position not mapped in existing datafile" }));
  await assert.rejects(r(A, B, "road"), /geen weg of pad/);
});

test("opslaan en weer laden geeft dezelfde punten en stukken", async () => {
  const s = await filled({ points: [A, B, C], modes: ["route", "straight"], legs: [null, null] });
  const m = mergeLegs(s)!;
  const saved = JSON.parse(JSON.stringify(toSaved(s, m, "gravel")));
  const { state, profile } = fromSaved(m.coords, m.ele, saved);
  assert.equal(profile, "gravel");
  assert.deepEqual(state.points, [A, B, C]);
  assert.deepEqual(state.modes, ["route", "straight"]);
  const m2 = mergeLegs(state)!;
  assert.deepEqual(m2.coords, m.coords);
  assert.deepEqual(m2.surface, m.surface);
  assert.ok(Math.abs(m2.distance_m - m.distance_m) < 1e-6);
});

test("route zonder editorgegevens (uit activiteit) wordt in stukken verdeeld", () => {
  const coords: LngLat[] = Array.from({ length: 201 }, (_, i) => [5 + i * 0.0005, 52] as LngLat); // ~6,8 km
  const { state } = fromSaved(coords, null, null);
  assert.ok(state.points.length >= 5 && state.points.length <= 41);
  const m = mergeLegs(state)!;
  assert.equal(m.coords.length, coords.length);
  assert.equal(state.legs[0]!.source, "import");
  assert.equal(splitTrack(coords.slice(0, 1), null).points.length, 1);
});

test("rondje van X km wordt per stuk opgebouwd", async () => {
  const s = await generateLoop(A, 10000, "road", 0, new LegCache(fakeRouter));
  assert.equal(s.points.length, 5);
  assert.deepEqual(s.points[0], s.points[4]);
  assert.ok(s.legs.every(Boolean));
  const d = mergeLegs(s)!.distance_m;
  assert.ok(Math.abs(d - 10000) / 10000 < 0.1, `afstand ${d}`);
});

test("GPX lezen en vereenvoudigen", () => {
  const gpx = `<?xml version="1.0"?><gpx><trk><name>Rondje &amp; zo</name><trkseg>
    <trkpt lat="52.0" lon="5.0"><ele>1.5</ele></trkpt>
    <trkpt lon="5.001" lat="52.0"/>
    <trkpt lat="52.0" lon="5.002"><ele>3</ele><time>x</time></trkpt>
  </trkseg></trk></gpx>`;
  const g = parseGpx(gpx);
  assert.equal(g.name, "Rondje & zo");
  assert.deepEqual(g.coords, [[5, 52], [5.001, 52], [5.002, 52]]);
  assert.deepEqual(g.ele, [1.5, null, 3]);
  const s = simplify(g.coords, g.ele);
  assert.equal(s.coords.length, 2); // middelste punt ligt op de lijn
});

test("straightLeg heeft geen hoogte en onbekende ondergrond", () => {
  const l: Leg = straightLeg(A, B);
  assert.equal(l.surface[1], "onbekend");
  assert.ok(l.distance_m > 600 && l.distance_m < 700);
});

test("eindig hier, begin hier en handmatig stuk", () => {
  const s: EditorState = { points: [A, B, C, D], modes: ["route", "route", "route"], legs: [straightLeg(A, B), null, null] };
  assert.deepEqual(endAt(s, 1).points, [A, B]);
  assert.deepEqual(startAt(s, 2).points, [C, D]);
  const m = setLegMode(s, 0, "straight");
  assert.deepEqual(m.modes, ["straight", "route", "route"]);
  assert.equal(m.legs[0], null);
});
