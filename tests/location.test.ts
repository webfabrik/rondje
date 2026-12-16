import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePoint } from "../src/lib/location.ts";

test("parsePoint leest EWKB-hex van PostGIS (met SRID)", () => {
  const p = parsePoint("0101000020E610000076DF313CF6D31140C8957A16841E4A40");
  assert.ok(p);
  assert.ok(Math.abs(p[0] - 4.457) < 0.01, `lng ${p[0]}`);
  assert.ok(Math.abs(p[1] - 52.239) < 0.01, `lat ${p[1]}`);
});

test("parsePoint leest GeoJSON en weigert onzin", () => {
  assert.deepEqual(parsePoint({ type: "Point", coordinates: [5.1, 52.1] }), [5.1, 52.1]);
  assert.equal(parsePoint(null), null);
  assert.equal(parsePoint("abc"), null);
  assert.equal(parsePoint({ type: "LineString", coordinates: [] }), null);
});
