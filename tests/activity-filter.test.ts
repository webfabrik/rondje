import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildTimeline,
  distanceLabel,
  filterHref,
  filterToRpc,
  isFiltered,
  monthEnd,
  monthKey,
  monthName,
  parseFilter,
  parseMonth,
  toggleLabel,
} from "../src/lib/activity-filter.ts";

test("parseFilter leest de URL en negeert onzin", () => {
  const f = parseFilter({ sport: "ride", afstand: "50-100", toon: "record,favoriet,onzin", q: "  Rondje  " });
  assert.deepEqual(f, { sport: "ride", minKm: 50, maxKm: 100, labels: ["record", "favoriet"], q: "Rondje" });
  assert.deepEqual(parseFilter({ sport: "voetbal", afstand: "abc", rondje: "geen-uuid" }), { labels: [] });
  assert.deepEqual(parseFilter(new URLSearchParams("afstand=150-")), { labels: [], minKm: 150 });
  assert.deepEqual(parseFilter({ afstand: "0-25" }), { labels: [], maxKm: 25 });
});

test("filterHref en parseFilter zijn elkaars omgekeerde", () => {
  const f = parseFilter({ sport: "run", afstand: "10-21", toon: "vaker,wedstrijd", q: "Bos" });
  const href = filterHref(f, "2017-06");
  assert.equal(href, "/?sport=run&afstand=10-21&toon=wedstrijd%2Cvaker&q=Bos&tot=2017-06");
  assert.deepEqual(parseFilter(new URLSearchParams(href.slice(2))), { ...f, labels: ["wedstrijd", "vaker"] });
  assert.equal(filterHref({ labels: [] }), "/");
  assert.equal(isFiltered({ labels: [] }), false);
  assert.equal(isFiltered({ labels: ["route"] }), true);
});

test("toggleLabel zet aan en uit", () => {
  const on = toggleLabel({ labels: [] }, "favoriet");
  assert.deepEqual(on.labels, ["favoriet"]);
  assert.deepEqual(toggleLabel(on, "favoriet").labels, []);
});

test("filterToRpc vertaalt naar de databasefilters", () => {
  assert.deepEqual(filterToRpc(parseFilter({ sport: "ride", afstand: "25-50", toon: "record,route,vaker,favoriet" })), {
    sport: "ride",
    min_m: 25000,
    max_m: 50000,
    record: true,
    favorite: true,
    route: true,
    repeat: true,
  });
  assert.equal(filterToRpc({ labels: ["wedstrijd"] }).event, "race");
  assert.equal(filterToRpc({ labels: ["evenement"] }).event, "event");
  assert.equal(filterToRpc({ labels: ["wedstrijd", "evenement"] }).event, "any");
});

test("afstandslabels", () => {
  assert.equal(distanceLabel(0, 25), "< 25 km");
  assert.equal(distanceLabel(50, 100), "50–100 km");
  assert.equal(distanceLabel(150, undefined), "150+ km");
});

test("maanden: grenzen in Nederlandse tijd", () => {
  assert.equal(parseMonth("2017-06"), "2017-06");
  assert.equal(parseMonth("2017-13"), undefined);
  assert.equal(parseMonth("x"), undefined);
  // Eind juni = 1 juli 00:00 zomertijd
  assert.equal(monthEnd("2017-06"), "2017-06-30T22:00:00.000Z");
  // Eind december = 1 januari 00:00 wintertijd
  assert.equal(monthEnd("2016-12"), "2016-12-31T23:00:00.000Z");
  // Eind maart = 1 april, al zomertijd
  assert.equal(monthEnd("2024-03"), "2024-03-31T22:00:00.000Z");
  assert.equal(monthKey("2017-06-30T22:30:00Z"), "2017-07");
  assert.equal(monthKey("2017-06-30T21:30:00Z"), "2017-06");
  assert.equal(monthName("2017-06"), "jun");
  assert.equal(monthName("2017-06", true), "juni 2017");
});

test("buildTimeline: jaren nieuwste eerst, alle twaalf maanden", () => {
  const t = buildTimeline([
    { month: "2026-11-01", activities: 3, distance_m: 100 },
    { month: "2017-06-01", activities: 2, distance_m: 50 },
    { month: "2017-01-01", activities: 1, distance_m: 10 },
  ]);
  assert.deepEqual(t.map((y) => y.year), [2026, 2017]);
  assert.equal(t[1].activities, 3);
  assert.equal(t[1].distance_m, 60);
  assert.equal(t[1].months.length, 12);
  assert.equal(t[1].months[5].key, "2017-06");
  assert.equal(t[1].months[5].activities, 2);
  assert.equal(t[1].months[4].activities, 0);
});
