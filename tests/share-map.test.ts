import { test } from "node:test";
import assert from "node:assert/strict";
import { fitView, mercator, projectedPath } from "../src/lib/share.ts";
import { layerOf, tileBox, tilesFor } from "../src/lib/share-map.ts";
import { cardTheme } from "../src/lib/share-card-formats.ts";

const lat = [52.15, 52.2, 52.24];
const lng = [4.42, 4.5, 4.44];
const box = { x: 90, y: 330, w: 900, h: 430 };

test("mercator: Greenwich op de evenaar ligt in het midden", () => {
  assert.deepEqual(mercator(0, 0), [0.5, 0.5]);
  const [, yNoord] = mercator(4, 52);
  assert.ok(yNoord < 0.5);
});

test("fitView zet de route gecentreerd en passend in het vak", () => {
  const v = fitView(lat, lng, box)!;
  const pts = lat.map((la, i) => mercator(lng[i], la)).map(([x, y]) => [x * v.scale + v.ox, y * v.scale + v.oy]);
  for (const [x, y] of pts) {
    assert.ok(x >= box.x - 0.01 && x <= box.x + box.w + 0.01);
    assert.ok(y >= box.y - 0.01 && y <= box.y + box.h + 0.01);
  }
  // Hoogte is hier de beperking: precies even hoog als het vak
  const ys = pts.map((p) => p[1]);
  assert.ok(Math.abs(Math.max(...ys) - Math.min(...ys) - box.h) < 0.01);
  assert.ok(v.zoom > 10 && v.zoom < 13);
  assert.equal(fitView([52, null], [4, null], box), null);
});

test("fitView zoomt niet eindeloos in op een stilstaande route", () => {
  const v = fitView([52, 52], [4, 4], box)!;
  assert.ok(v.zoom <= 16);
});

test("projectedPath breekt bij ontbrekende punten", () => {
  const v = fitView(lat, lng, box)!;
  const d = projectedPath([52.15, 52.2, null, 52.24, 52.23], [4.42, 4.5, null, 4.44, 4.43], v)!;
  assert.equal((d.match(/M/g) ?? []).length, 2);
});

test("tilesFor bedekt het hele kaartje met hooguit 16 tegels", () => {
  const v = fitView(lat, lng, box)!;
  const tiles = tilesFor(v, 1080, 1080);
  assert.ok(tiles.length > 0 && tiles.length <= 16);
  const boxes = tiles.map((t) => tileBox(t, v));
  assert.ok(Math.min(...boxes.map((b) => b.x)) <= 0);
  assert.ok(Math.min(...boxes.map((b) => b.y)) <= 0);
  assert.ok(Math.max(...boxes.map((b) => b.x + b.w)) >= 1080);
  assert.ok(Math.max(...boxes.map((b) => b.y + b.h)) >= 1080);
  assert.ok(tiles.every((t) => t.z <= 14));
});

test("layerOf kiest wat we tekenen", () => {
  assert.equal(layerOf("water", undefined), "water");
  assert.equal(layerOf("landcover", "wood"), "green");
  assert.equal(layerOf("landcover", "sand"), null);
  assert.equal(layerOf("transportation", "primary"), "major");
  assert.equal(layerOf("transportation", "path"), "minor");
  assert.equal(layerOf("transportation", "rail"), null);
  assert.equal(layerOf("building", undefined), null);
});

test("cardTheme valt terug op donker", () => {
  assert.equal(cardTheme("licht"), "licht");
  assert.equal(cardTheme("donker"), "donker");
  assert.equal(cardTheme(null), "donker");
  assert.equal(cardTheme("roze"), "donker");
});
