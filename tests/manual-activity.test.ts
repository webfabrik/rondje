import { test } from "node:test";
import assert from "node:assert/strict";
import { buildManualPayload, defaultName, durationSeconds, manualType, type ManualInput } from "../src/lib/manual-activity.ts";

const base: ManualInput = {
  type: "strength",
  name: "",
  date: "2026-12-20",
  time: "19:30",
  hours: "1",
  minutes: "5",
  seconds: "",
  distanceKm: "",
  elevationM: "",
  avgHr: "",
  maxHr: "",
  calories: "",
  note: "",
  routeId: null,
};
const opts = { toIso: (d: string, t: string) => `${d}T${t}:00Z`, timezone: "Europe/Amsterdam", now: new Date("2026-12-20T21:00:00Z") };
const ok = (input: Partial<ManualInput>) => {
  const r = buildManualPayload({ ...base, ...input }, opts);
  if ("error" in r) throw new Error(r.error);
  return r.payload;
};
const err = (input: Partial<ManualInput>) => {
  const r = buildManualPayload({ ...base, ...input }, opts);
  assert.ok("error" in r, "verwacht een foutmelding");
  return r.error;
};

test("durationSeconds telt uren, minuten en seconden op", () => {
  assert.equal(durationSeconds("1", "5", ""), 3900);
  assert.equal(durationSeconds("", "", "45"), 45);
  assert.ok(Number.isNaN(durationSeconds("x", "", "")));
});

test("sportschool: kracht wordt sport other met Garmin-subsport", () => {
  const p = ok({ calories: "320", note: "  benen  " });
  assert.equal(p.sport, "other");
  assert.equal(p.sub_sport, "strengthTraining");
  assert.equal(p.name, "Krachttraining");
  assert.equal(p.elapsed_time_s, 3900);
  assert.equal(p.calories, 320);
  assert.equal(p.note, "benen");
  assert.equal(p.start_time, "2026-12-20T19:30:00.000Z");
});

test("afstand met komma en standaardnaam per dagdeel", () => {
  const p = ok({ type: "run", distanceKm: "10,5", elevationM: "42" });
  assert.equal(p.distance_m, 10500);
  assert.equal(p.elevation_gain_m, 42);
  assert.equal(p.name, "Hardlopen 's avonds");
  assert.equal(defaultName(manualType("ride"), "08:00"), "Fietsen 's ochtends");
});

test("route en hoogtemeters alleen voor buitensporten", () => {
  const id = "00000000-0000-4000-8000-000000000123";
  assert.equal(ok({ type: "ride", routeId: id }).route_id, id);
  const binnen = ok({ type: "indoor_ride", routeId: id, elevationM: "100" });
  assert.equal(binnen.route_id, null);
  assert.equal(binnen.elevation_gain_m, null);
});

test("ongeldige invoer geeft een Nederlandse melding", () => {
  assert.match(err({ hours: "", minutes: "" }), /hoe lang/);
  assert.match(err({ date: "" }), /datum/);
  assert.match(err({ date: "2026-12-21" }), /toekomst/);
  assert.match(err({ avgHr: "300" }), /hartslag/);
  assert.match(err({ avgHr: "150", maxHr: "140" }), /lager/);
  assert.match(err({ distanceKm: "abc" }), /afstand/);
});
