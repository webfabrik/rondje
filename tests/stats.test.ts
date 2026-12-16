import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bestAverage,
  bestEfforts,
  computeSplits,
  elevationGainLoss,
  heartRateZones,
  movingTime,
  normalizedPower,
  sampleIndices,
  nearestPos,
  timeInZones,
} from "../src/lib/stats.ts";

// 3,5 km in 1050 s: constant 3,33 m/s (5:00 /km), elke seconde een sample.
const N = 1051;
const time = Array.from({ length: N }, (_, i) => i);
const dist = time.map((t) => (t * 3500) / 1050);
const alt = time.map((t) => (t < 525 ? t * 0.1 : 52.5 - (t - 525) * 0.05));
const hr = time.map((t) => (t < 300 ? 120 : t < 700 ? 150 : 175));

test("splits per km met korter laatste stuk", () => {
  const s = computeSplits({ time_s: time, distance_m: dist, altitude_m: alt, heart_rate: hr }, 1000);
  assert.equal(s.length, 4);
  assert.deepEqual(s.map((x) => Math.round(x.distance_m)), [1000, 1000, 1000, 500]);
  assert.ok(Math.abs(s[0].time_s - 300) <= 1);
  assert.ok(Math.abs((s[0].speed_mps ?? 0) - 3.333) < 0.02);
  assert.equal(s[0].avg_heart_rate, 120);
  assert.ok((s[0].elevation_diff_m ?? 0) > 29);
});

test("geen splits zonder afstand (loopband met nullen)", () => {
  assert.deepEqual(computeSplits({ time_s: time, distance_m: time.map(() => 0) }), []);
});

test("stijging en daling met ruisdrempel", () => {
  assert.deepEqual(elevationGainLoss([0, 1, 0, 1, 0, 1]), { gain: 0, loss: 0 });
  const { gain, loss } = elevationGainLoss(alt);
  assert.ok(Math.abs(gain - 52.5) < 2.5);
  assert.ok(Math.abs(loss - 26.25) < 2.5);
});

test("hartslagzones standaard en eigen grenzen", () => {
  const z = heartRateZones(190);
  assert.deepEqual(z.map((x) => x.min), [0, 114, 133, 152, 171]);
  assert.equal(z[4].max, null);
  const own = heartRateZones(190, [120, 140, 160, 175]);
  assert.equal(own[1].min, 120);
  const t = timeInZones(time, hr, z);
  assert.equal(t.reduce((a, b) => a + b, 0), 1050);
  assert.equal(t[1], 299); // 120 bpm, seconden 1..299
  assert.equal(t[2], 400); // 150 bpm valt in zone 3 (133-152)
  assert.equal(t[4], 351);
});

test("beste prestaties over afstand", () => {
  const b = bestEfforts(time, dist, [1000, 5000]);
  assert.equal(b.length, 1);
  assert.ok(Math.abs(b[0].time_s - 300) <= 1);
});

test("beweegtijd negeert stilstand", () => {
  const t = [0, 1, 2, 3, 63, 64];
  const v = [3, 3, 3, 0, 0, 3];
  assert.equal(movingTime(t, v), 3);
});

test("beste gemiddelde en normalized power", () => {
  const p = time.map((t) => (t >= 100 && t < 400 ? 300 : 150));
  const best = bestAverage(time, p, 300);
  assert.ok(best != null && best > 295);
  const np = normalizedPower(time, time.map(() => 200));
  assert.ok(np != null && Math.abs(np - 200) < 0.5);
});

test("samples en dichtstbijzijnde positie", () => {
  const idx = sampleIndices(10001, 101);
  assert.equal(idx.length, 101);
  assert.equal(idx[0], 0);
  assert.equal(idx[100], 10000);
  assert.equal(nearestPos(idx, 149), 1);
  assert.equal(nearestPos(idx, 151), 2);
});
