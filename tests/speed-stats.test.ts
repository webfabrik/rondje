import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activitySpeed,
  displayLabel,
  displaySpeed,
  fastest,
  median,
  speedBins,
  speedSample,
  yearRows,
  yearsOf,
  type NumberActivity,
} from "../src/lib/speed-stats.ts";

let n = 0;
function act(sport: NumberActivity["sport"], km: number, minutes: number, date = "2026-06-01T08:00:00Z"): NumberActivity {
  return {
    id: `a${++n}`,
    name: null,
    sport,
    start_time: date,
    distance_m: km * 1000,
    moving_time_s: minutes * 60,
    elapsed_time_s: minutes * 60,
    avg_speed_mps: null,
    elevation_gain_m: null,
  };
}

test("activitySpeed: afstand / bewegingstijd, anders de snelheid van de bron", () => {
  assert.equal(activitySpeed({ distance_m: 1000, moving_time_s: 200, avg_speed_mps: 3 }), 5);
  assert.equal(activitySpeed({ distance_m: null, moving_time_s: 200, avg_speed_mps: 3 }), 3);
  assert.equal(activitySpeed({ distance_m: null, moving_time_s: null, avg_speed_mps: 0 }), null);
});

test("speedSample laat meetfouten en heel korte stukjes weg", () => {
  const acts = [act("run", 10, 50), act("run", 0.2, 1), act("run", 10, 10), act("ride", 50, 100)];
  assert.deepEqual(
    speedSample(acts, "run").map((s) => s.a.distance_m),
    [10000],
  );
});

test("displaySpeed: km/u voor fietsen, seconden per km voor lopen", () => {
  assert.equal(displaySpeed(10, "ride"), 36);
  assert.equal(displaySpeed(1000 / 300, "run"), 300);
  assert.equal(displayLabel(300, "run"), "5:00");
  assert.equal(displayLabel(27.5, "ride"), "27,5");
});

test("median", () => {
  assert.equal(median([]), null);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
});

test("speedBins: mooie stappen, open buitenste staafjes en alles geteld", () => {
  const kmh = [22, 24, 25, 26, 26.5, 27, 28, 29, 30, 45];
  const bins = speedBins(kmh.map((v) => v / 3.6), "ride");
  assert.equal(bins.reduce((s, b) => s + b.count, 0), kmh.length);
  assert.equal(bins[bins.length - 1].to, undefined, "uitschieter in een open staafje");
  assert.ok(bins.length <= 10);
  // Filtergrenzen in km/u sluiten op elkaar aan.
  for (let i = 1; i < bins.length; i++) assert.equal(bins[i].minKmh, bins[i - 1].maxKmh);
});

test("speedBins voor lopen: tempo van snel naar langzaam, filter in km/u", () => {
  const paces = [270, 290, 300, 305, 310, 320, 330, 345, 360]; // s/km
  const bins = speedBins(paces.map((p) => 1000 / p), "run");
  assert.equal(bins.reduce((s, b) => s + b.count, 0), paces.length);
  assert.ok(bins[0].label < bins[bins.length - 1].label || bins[0].to! <= bins[1].from!);
  const b = bins.find((x) => x.from === 300)!;
  assert.ok(b, "staafje vanaf 5:00");
  // 5:00 /km = 12 km/u is de bovengrens (sneller hoort in het vorige staafje).
  assert.equal(b.maxKmh, 12);
  assert.ok(b.minKmh! < 12);
});

test("yearRows en yearsOf: per jaar, nieuwste eerst, met typische snelheid", () => {
  const acts = [
    act("ride", 60, 120, "2025-05-01T08:00:00Z"),
    act("ride", 30, 60, "2025-06-01T08:00:00Z"),
    act("ride", 50, 90, "2026-05-01T08:00:00Z"),
    act("run", 10, 50, "2024-05-01T08:00:00Z"),
  ];
  const rows = yearRows(acts, "ride");
  assert.deepEqual(
    rows.map((r) => [r.year, r.activities, r.distance_m, r.longest_m]),
    [
      [2026, 1, 50000, 50000],
      [2025, 2, 90000, 60000],
    ],
  );
  assert.equal(rows[1].medianMps, 60000 / 7200);
  assert.deepEqual(yearsOf(acts), [2026, 2025, 2024]);
  assert.deepEqual(yearsOf(acts, "run"), [2024]);
});

test("fastest: alleen vanaf een minimale afstand, snelste eerst", () => {
  const acts = [act("ride", 10, 15), act("ride", 40, 80), act("ride", 25, 45)];
  assert.deepEqual(
    fastest(acts, "ride").map((f) => f.a.distance_m),
    [25000, 40000],
  );
});
