import { test } from "node:test";
import assert from "node:assert/strict";
import { toGpx, gpxFileName } from "../src/lib/gpx.ts";

test("toGpx maakt geldige trackpunten met hoogte", () => {
  const gpx = toGpx({ name: "Rondje <Noordwijk> & terug", coords: [[4.45, 52.24], [4.46, 52.25]], elevations: [1.5, null] });
  assert.match(gpx, /<name>Rondje &lt;Noordwijk&gt; &amp; terug<\/name>/);
  assert.match(gpx, /<trkpt lat="52.240000" lon="4.450000"><ele>1.5<\/ele><\/trkpt>/);
  assert.match(gpx, /<trkpt lat="52.250000" lon="4.460000"><\/trkpt>/);
  assert.equal(gpxFileName("Rondje Noordwijk!"), "rondje-noordwijk.gpx");
});
