import { test } from "node:test";
import assert from "node:assert/strict";
import {
  effortName,
  formSeries,
  formStatus,
  highlightChips,
  milestones,
  mondayOf,
  sumWeeks,
  trimp,
  weekStreaks,
  weeklySeries,
  type Highlight,
  type WeekRow,
} from "../src/lib/insights.ts";

const h = (p: Partial<Highlight>): Highlight => ({
  activity_id: "a",
  sport: "run",
  kind: "pr",
  effort_kind: "distance",
  target: 5000,
  value: 1500,
  current_rank: 1,
  ...p,
});

test("effortName herkent standaardafstanden en vermogensduren", () => {
  assert.equal(effortName("distance", 5000), "5 km");
  assert.equal(effortName("distance", 21097.5), "halve marathon");
  assert.equal(effortName("distance", 1609.344), "1 mijl");
  assert.equal(effortName("power", 1200), "20 min");
});

test("highlightChips: records eerst, langste afstand eerst, max 3", () => {
  const chips = highlightChips([
    h({ kind: "top3", target: 1000, current_rank: 2 }),
    h({ kind: "longest", effort_kind: null, target: null, value: 12000 }),
    h({ kind: "pr", target: 1000 }),
    h({ kind: "pr", target: 10000, current_rank: 3 }),
  ]);
  assert.equal(chips.length, 3);
  assert.equal(chips[0].label, "PR 10 km");
  assert.equal(chips[0].tone, "silver"); // inmiddels niet meer de beste
  assert.match(chips[0].title, /3e beste/);
  assert.equal(chips[1].label, "PR 1 km");
  assert.equal(chips[1].tone, "gold");
  assert.equal(chips[2].label, "Langste run");
});

test("highlightChips: vermogen en top 3", () => {
  const [a, b] = highlightChips([
    h({ sport: "ride", kind: "top3", effort_kind: "power", target: 300, value: 280.4, current_rank: 2 }),
    h({ sport: "ride", kind: "most_elevation", effort_kind: null, target: null, value: 812 }),
  ]);
  assert.equal(a.label, "Meeste hoogtemeters");
  assert.equal(b.label, "2e beste 5 min vermogen");
  assert.match(b.title, /280 W/);
});

const row = (week: string, sport: "run" | "ride", distance_m: number, activities = 1): WeekRow => ({
  sport,
  week,
  activities,
  distance_m,
  time_s: 3600 * activities,
  elevation_gain_m: 100 * activities,
  longest_m: distance_m,
  max_elevation_m: 100,
});

test("mondayOf geeft de maandag van de week", () => {
  assert.equal(mondayOf(new Date(2026, 11, 16)), "2026-12-14"); // woensdag
  assert.equal(mondayOf(new Date(2026, 11, 20)), "2026-12-14"); // zondag
  assert.equal(mondayOf(new Date(2026, 11, 14)), "2026-12-14");
});

test("sumWeeks telt op met filter op periode en sport", () => {
  const rows = [row("2026-11-30", "run", 10000), row("2026-12-07", "ride", 50000), row("2026-12-14", "run", 5000, 2)];
  assert.deepEqual(sumWeeks(rows), { activities: 4, distance_m: 65000, time_s: 4 * 3600, elevation_gain_m: 400 });
  assert.equal(sumWeeks(rows, { from: "2026-12-07" }).distance_m, 55000);
  assert.equal(sumWeeks(rows, { sport: "run" }).activities, 3);
});

test("weeklySeries vult lege weken met 0", () => {
  const s = weeklySeries([row("2026-12-14", "run", 5000), row("2026-11-30", "ride", 20000)], new Date(2026, 11, 16), 3);
  assert.deepEqual(
    s.map((w) => [w.week, w.totals.distance_m]),
    [
      ["2026-11-30", 20000],
      ["2026-12-07", 0],
      ["2026-12-14", 5000],
    ],
  );
  assert.equal(weeklySeries([row("2026-12-14", "ride", 5000)], new Date(2026, 11, 16), 1, "run")[0].totals.distance_m, 0);
});

test("weekStreaks: huidige reeks loopt door als deze week nog leeg is", () => {
  const today = new Date(2026, 11, 16);
  assert.deepEqual(weekStreaks(["2026-11-30", "2026-12-07"], today), { current: 2, longest: 2 });
  assert.deepEqual(weekStreaks(["2026-11-16", "2026-11-30", "2026-12-07", "2026-12-14"], today), { current: 3, longest: 3 });
  assert.deepEqual(weekStreaks(["2026-11-23"], today), { current: 0, longest: 1 });
  assert.deepEqual(weekStreaks([], today), { current: 0, longest: 0 });
});

test("trimp: hogere hartslag en langere duur geven meer belasting", () => {
  const easy = trimp(3600, 130, 50, 190);
  const hard = trimp(3600, 170, 50, 190);
  assert.ok(hard > easy * 1.5);
  assert.ok(Math.abs(trimp(7200, 130, 50, 190) - 2 * easy) < 1e-9);
  assert.equal(trimp(0, 150, 50, 190), 0);
  assert.ok(trimp(3600, null, 50, 190) > 0); // zonder hartslag een schatting
});

test("formSeries: na een trainingsblok is de vorm negatief, na rust positief", () => {
  const today = new Date(2026, 11, 16, 12);
  const acts = [];
  // Zes weken lang elke dag een uur, eindigend twee weken geleden.
  for (let d = 56; d > 14; d--) {
    const t = new Date(today);
    t.setDate(t.getDate() - d);
    acts.push({ start_time: t.toISOString(), time_s: 3600, avg_heart_rate: 150 });
  }
  const s = formSeries(acts, today, { restHr: 50, maxHr: 190, days: 60 });
  assert.equal(s.length, 60);
  assert.equal(s[s.length - 1].date, "2026-12-16");
  const endOfBlock = s[s.length - 15];
  assert.ok(endOfBlock.form < 0, "moe aan het eind van het blok");
  const last = s[s.length - 1];
  assert.ok(last.form > 0, "fris na twee weken rust");
  assert.ok(last.fitness > 20);
  assert.equal(formStatus(last).tone, "good");
  assert.equal(formStatus(undefined).label, "Nog te weinig data");
});

test("milestones: behaalde treden plus het volgende doel", () => {
  const rows = [row("2026-12-07", "run", 60000, 3), row("2026-12-14", "run", 60000, 9)];
  const m = milestones(rows, new Date(2026, 11, 16));
  const count = m.filter((x) => x.id.startsWith("count-"));
  assert.deepEqual(
    count.map((x) => [x.id, x.achieved]),
    [
      ["count-1", true],
      ["count-10", true],
      ["count-25", false],
    ],
  );
  const run = m.filter((x) => x.id.startsWith("dist-run-"));
  assert.deepEqual(run.map((x) => x.title), ["50 km gelopen", "100 km gelopen", "250 km gelopen"]);
  assert.ok(Math.abs(run[2].progress - 120 / 250) < 1e-9);
  assert.ok(m.some((x) => x.id === "streak-2" && x.achieved));
});
