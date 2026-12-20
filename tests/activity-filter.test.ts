import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activeFilterCount,
  buildTimeline,
  cycleKm,
  cycleLabel,
  cycleSport,
  kmState,
  labelState,
  sportState,
  type ActivityFilter,
  distanceLabel,
  filterHref,
  filterToRpc,
  isFiltered,
  monthEnd,
  monthKey,
  monthName,
  parseFilter,
  parseMonth,
  speedFilterLabel,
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

test("snelheid en plek (vanuit Inzichten) gaan heen en terug via de URL", () => {
  const f = parseFilter({ sport: "ride", snelheid: "25-27.5", bij: "4.44123,52.24567,2.5", plek: "Noordwijk" });
  assert.deepEqual(f, {
    labels: [],
    sport: "ride",
    minKmh: 25,
    maxKmh: 27.5,
    near: { lng: 4.44123, lat: 52.24567, km: 2.5 },
    place: "Noordwijk",
  });
  assert.equal(filterHref(f), "/?sport=ride&snelheid=25-27.5&bij=4.4412%2C52.2457%2C2.5&plek=Noordwijk");
  assert.ok(isFiltered({ labels: [], minKmh: 10 }));
  assert.ok(isFiltered({ labels: [], near: { lng: 4, lat: 52, km: 2 } }));
  const rpc = filterToRpc(f);
  assert.equal(rpc.min_mps, 25 / 3.6);
  assert.equal(rpc.max_mps, 27.5 / 3.6);
  assert.deepEqual([rpc.near_lng, rpc.near_lat, rpc.near_m], [4.44123, 52.24567, 2500]);
  // Onzin wordt genegeerd; zonder plek ook geen plaatsnaam.
  assert.deepEqual(parseFilter({ snelheid: "hard", bij: "999,52", plek: "X" }), { labels: [] });
  assert.equal(parseFilter({ bij: "4,52" }).near?.km, 2);
});

test("speedFilterLabel toont km/u bij fietsen en tempo bij lopen", () => {
  assert.equal(speedFilterLabel(25, 27.5, "ride"), "25–27,5 km/u");
  assert.equal(speedFilterLabel(30, undefined, "ride"), "30+ km/u");
  assert.equal(speedFilterLabel(undefined, 20), "< 20 km/u");
  // 12 km/u = 5:00 /km, 10 km/u = 6:00 /km
  assert.equal(speedFilterLabel(10, 12, "run"), "5:00–6:00 /km");
  assert.equal(speedFilterLabel(12, undefined, "run"), "< 5:00 /km");
  assert.equal(speedFilterLabel(undefined, 10, "run"), "6:00+ /km");
});

test("filterknop gaat rond: alleen → verbergen → uit", () => {
  const leeg: ActivityFilter = { labels: [] };
  const vak: [number, number] = [50, 100];
  const alleen = cycleKm(leeg, vak);
  assert.equal(kmState(alleen, vak), "alleen");
  assert.equal(filterHref(alleen), "/?afstand=50-100");
  const zonder = cycleKm(alleen, vak);
  assert.equal(kmState(zonder, vak), "zonder");
  assert.equal(filterHref(zonder), "/?zonder-afstand=50-100");
  assert.deepEqual(filterToRpc(zonder), { not_min_m: 50000, not_max_m: 100000 });
  assert.equal(kmState(cycleKm(zonder, vak), vak), null);
  assert.equal(isFiltered(cycleKm(zonder, vak)), false);

  // Onderste vak verbergen: alles korter dan 25 km weg.
  assert.deepEqual(filterToRpc(cycleKm(cycleKm(leeg, [0, 25]), [0, 25])), { not_min_m: 0, not_max_m: 25000 });

  const run = cycleSport(cycleSport(leeg, "run"), "run");
  assert.deepEqual(run, { ...leeg, sport: undefined, notSport: "run", minKm: undefined, maxKm: undefined, notMinKm: undefined, notMaxKm: undefined });
  assert.equal(sportState(run, "run"), "zonder");
  assert.equal(filterToRpc(run).not_sport, "run");
  // Een andere sport kiezen vervangt het verbergen.
  assert.equal(sportState(cycleSport(run, "ride"), "run"), null);

  const fav = cycleLabel(cycleLabel(leeg, "favoriet"), "favoriet");
  assert.equal(labelState(fav, "favoriet"), "zonder");
  assert.deepEqual(fav.labels, []);
  assert.equal(filterHref(fav), "/?zonder=favoriet");
  assert.deepEqual(cycleLabel(fav, "favoriet"), leeg);
  assert.equal(filterToRpc({ labels: [], notLabels: ["wedstrijd", "evenement"] }).not_event, "any");
  assert.equal(activeFilterCount({ labels: ["record"], notLabels: ["favoriet"], notSport: "walk" }), 3);
});

test("parseFilter leest verbergen en laat 'alleen' winnen", () => {
  const f = parseFilter(new URLSearchParams("zonder-sport=walk&zonder-afstand=150-&zonder=record,onzin"));
  assert.deepEqual(f, { labels: [], notSport: "walk", notMinKm: 150, notLabels: ["record"] });
  assert.deepEqual(parseFilter({ sport: "run", "zonder-sport": "run" }), { labels: [], sport: "run" });
  assert.deepEqual(parseFilter({ toon: "record", zonder: "record" }), { labels: ["record"] });
  assert.equal(filterHref(f), "/?zonder-sport=walk&zonder-afstand=150-&zonder=record");
});
