import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALL_SHARE_FIELDS,
  elevationPath,
  isShareToken,
  routePath,
  shareFieldSet,
  shareFieldsToStore,
  shareSummary,
  shareUrl,
} from "../src/lib/share.ts";

test("null in het profiel betekent alles delen", () => {
  assert.equal(shareFieldSet(null).size, ALL_SHARE_FIELDS.length);
  assert.equal(shareSummary(null), "Alles");
});

test("onbekende velden vallen weg", () => {
  assert.deepEqual([...shareFieldSet(["map", "geheim", "speed"])], ["map", "speed"]);
  assert.equal(shareSummary(["map", "speed"]), `2 van ${ALL_SHARE_FIELDS.length} onderdelen`);
});

test("alles aangevinkt wordt null opgeslagen, anders in vaste volgorde", () => {
  assert.equal(shareFieldsToStore(ALL_SHARE_FIELDS), null);
  assert.deepEqual(shareFieldsToStore(["speed", "map"]), ["map", "speed"]);
  assert.deepEqual(shareFieldsToStore([]), []);
});

test("deellink en tokencontrole", () => {
  assert.equal(shareUrl("https://rondje.webfabrik.nl/", "abc_DEF-1234"), "https://rondje.webfabrik.nl/deel/abc_DEF-1234");
  assert.ok(isShareToken("bt_B0Kbpa_vBZcbk"));
  assert.ok(!isShareToken("kort"));
  assert.ok(!isShareToken("met spatie en/of slash"));
});

test("routePath past de route in het vak en breekt bij ontbrekende punten", () => {
  const box = { x: 10, y: 20, w: 100, h: 50 };
  const d = routePath([52, 52.01, null, 52.02], [4, 4.01, null, 4.02], box)!;
  assert.match(d, /^M/);
  assert.equal((d.match(/M/g) ?? []).length, 2); // twee stukken
  for (const [, x, y] of d.matchAll(/[ML]([\d.]+) ([\d.]+)/g)) {
    assert.ok(+x >= 10 - 0.1 && +x <= 110 + 0.1, `x ${x}`);
    assert.ok(+y >= 20 - 0.1 && +y <= 70 + 0.1, `y ${y}`);
  }
  assert.equal(routePath(null, null, box), null);
  assert.equal(routePath([52, null], [4, null], box), null);
});

test("routePath beperkt het aantal punten", () => {
  const n = 5000;
  const lat = Array.from({ length: n }, (_, i) => 52 + i / n);
  const lng = Array.from({ length: n }, (_, i) => 4 + Math.sin(i / 100) / 100);
  const d = routePath(lat, lng, { x: 0, y: 0, w: 100, h: 100 }, 500)!;
  assert.ok((d.match(/[ML]/g) ?? []).length <= 500);
});

test("elevationPath maakt een gesloten vlak, of null zonder hoogte", () => {
  const d = elevationPath([1, 5, 3, null, 8], { x: 0, y: 0, w: 200, h: 40 })!;
  assert.match(d, /Z$/);
  assert.equal(elevationPath(null, { x: 0, y: 0, w: 1, h: 1 }), null);
  assert.equal(elevationPath([null, 3], { x: 0, y: 0, w: 1, h: 1 }), null);
});
