import { test } from "node:test";
import assert from "node:assert/strict";
import { generatePlan, matchWorkouts, weekStart, localDate, suggestGoalDate, daysBetween } from "../src/lib/training.ts";

test("weekStart geeft maandag", () => {
  assert.equal(weekStart("2026-12-16"), "2026-12-14"); // woensdag -> maandag
  assert.equal(weekStart("2026-12-20"), "2026-12-14"); // zondag -> maandag
  assert.equal(weekStart("2026-12-14"), "2026-12-14");
});

test("localDate rekent in Nederlandse tijd", () => {
  assert.equal(localDate("2026-06-30T23:30:00Z"), "2026-07-01");
});

test("halve marathon in 10 weken: opbouw, afbouw en doel op de doeldag", () => {
  const plan = generatePlan({
    sport: "run",
    goalDistanceM: 21_100,
    startDate: "2027-01-04",
    goalDate: "2027-03-14",
    sessionsPerWeek: 3,
  });
  assert.equal(plan.at(-1)!.date, "2027-03-14");
  assert.equal(plan.at(-1)!.kind, "race");
  assert.equal(plan.at(-1)!.distance_m, 21_100);
  assert.ok(plan.every((w) => w.date >= "2027-01-04" && w.date <= "2027-03-14"));
  assert.equal(new Set(plan.map((w) => w.date)).size, plan.length, "geen dubbele dagen");
  const longs = plan.filter((w) => w.kind === "long").map((w) => w.distance_m!);
  assert.ok(longs[0] < Math.max(...longs), "lange duur loopt op");
  assert.ok(Math.max(...longs) <= 21_100);
  assert.ok(plan.filter((w) => w.date < "2027-01-11").length === 3, "3 trainingen in week 1");
});

test("fietsplan met 4 trainingen per week, afstanden in stappen van 5 km", () => {
  const plan = generatePlan({
    sport: "ride",
    goalDistanceM: 150_000,
    startDate: "2027-03-01",
    goalDate: "2027-05-15",
    sessionsPerWeek: 4,
  });
  assert.equal(plan.at(-1)!.kind, "race");
  assert.ok(plan.filter((w) => w.kind !== "race").every((w) => w.distance_m! % 5_000 === 0));
  assert.equal(plan.filter((w) => w.date < "2027-03-08").length, 4);
});

test("te korte periode geeft een nette fout", () => {
  assert.throws(
    () =>
      generatePlan({
        sport: "run",
        goalDistanceM: 10_000,
        startDate: "2027-01-01",
        goalDate: "2027-01-03",
        sessionsPerWeek: 3,
      }),
    /minstens een week/,
  );
});

test("matchWorkouts koppelt op dag en sport, handmatige koppeling gaat voor", () => {
  const workouts = [
    { id: "w1", date: "2027-01-05", kind: "easy" as const, activity_id: null },
    { id: "w2", date: "2027-01-07", kind: "interval" as const, activity_id: null },
    { id: "w3", date: "2027-01-10", kind: "long" as const, activity_id: "a9" },
  ];
  const acts = [
    { id: "a1", sport: "run", start_time: "2027-01-05T07:00:00Z" },
    { id: "a2", sport: "ride", start_time: "2027-01-07T07:00:00Z" },
    { id: "a9", sport: "run", start_time: "2027-01-11T07:00:00Z" },
  ];
  const m = matchWorkouts(workouts, acts, "run");
  assert.equal(m.get("w1")?.id, "a1");
  assert.equal(m.has("w2"), false, "fietsrit telt niet voor een looptraining");
  assert.equal(m.get("w3")?.id, "a9");
});

test("fitnessFromHistory en schema dat begint bij je huidige vorm", async () => {
  const { fitnessFromHistory, suggestedSessions } = await import("../src/lib/training.ts");
  const acts = [
    { sport: "run", start_time: "2027-01-02T08:00:00Z", distance_m: 14_000 },
    { sport: "run", start_time: "2026-12-29T08:00:00Z", distance_m: 8_000 },
    { sport: "run", start_time: "2026-12-26T08:00:00Z", distance_m: 12_000 },
    { sport: "run", start_time: "2026-12-22T08:00:00Z", distance_m: 8_000 },
    { sport: "ride", start_time: "2027-01-01T08:00:00Z", distance_m: 80_000 },
    { sport: "run", start_time: "2026-09-01T08:00:00Z", distance_m: 30_000 }, // te oud
  ];
  const f = fitnessFromHistory(acts, "run", "2027-01-04");
  assert.equal(f.count, 4);
  assert.equal(f.longestM, 14_000);
  assert.equal(f.weeklyDistanceM, 42_000 / 4);
  assert.equal(suggestedSessions(f), 3);

  const plan = generatePlan({
    sport: "run",
    goalDistanceM: 21_100,
    startDate: "2027-01-04",
    goalDate: "2027-03-14",
    sessionsPerWeek: 3,
    current: f,
  });
  const longs = plan.filter((w) => w.kind === "long").map((w) => w.distance_m!);
  assert.equal(longs[0], 14_000, "eerste lange duur = huidige langste");
  for (let i = 1; i < longs.length; i++)
    assert.ok(longs[i] <= Math.max(...longs.slice(0, i)) * 1.12 + 500, "max ~10% per week boven het eerdere maximum");
});

test("suggestRoute kiest een route van dezelfde sport binnen 15%", async () => {
  const { suggestRoute } = await import("../src/lib/training.ts");
  const routes = [
    { id: "r1", name: "Rondje bos", sport: "run", distance_m: 10_400 },
    { id: "r2", name: "Fiets", sport: "ride", distance_m: 10_000 },
    { id: "r3", name: "Lang", sport: "run", distance_m: 16_000 },
  ];
  assert.equal(suggestRoute(routes, "run", 10_000)?.id, "r1");
  assert.equal(suggestRoute(routes, "run", 13_000), null);
  assert.equal(suggestRoute(routes, "ride", 11_000)?.id, "r2");
});

test("richtdatum zonder doeldatum: zondag, langer bij grotere afstand, korter met goede vorm", () => {
  const start = "2026-12-16";
  const fiveK = suggestGoalDate({ sport: "run", goalDistanceM: 5_000, startDate: start });
  const marathon = suggestGoalDate({ sport: "run", goalDistanceM: 42_200, startDate: start });
  assert.equal(new Date(`${fiveK}T00:00:00Z`).getUTCDay(), 0);
  assert.ok(daysBetween(start, fiveK) >= 5 * 7);
  assert.ok(daysBetween(start, marathon) > daysBetween(start, fiveK));
  assert.ok(daysBetween(start, marathon) <= 30 * 7);

  const fit = { weeklyDistanceM: 40_000, longestM: 18_000, sessionsPerWeek: 4, count: 16 };
  const unfit = { weeklyDistanceM: 8_000, longestM: 4_000, sessionsPerWeek: 2, count: 6 };
  const half = (current: typeof fit) => suggestGoalDate({ sport: "run", goalDistanceM: 21_100, startDate: start, current });
  assert.ok(daysBetween(start, half(fit)) < daysBetween(start, half(unfit)));
});

test("met de richtdatum ontstaat een gevuld schema dat eindigt met het doel", () => {
  const startDate = "2026-12-16";
  const goalDate = suggestGoalDate({ sport: "ride", goalDistanceM: 150_000, startDate });
  const plan = generatePlan({ sport: "ride", goalDistanceM: 150_000, startDate, goalDate, sessionsPerWeek: 3 });
  assert.ok(plan.length > 10);
  assert.equal(plan.at(-1)?.kind, "race");
  assert.equal(plan.at(-1)?.date, goalDate);
});
