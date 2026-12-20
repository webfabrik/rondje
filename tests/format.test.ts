import { test } from "node:test";
import assert from "node:assert/strict";
import { providerLabel } from "../src/lib/format.ts";

test("providerLabel toont bekende bronnen netjes en laat onbekende staan", () => {
  assert.equal(providerLabel("garmin"), "Garmin");
  assert.equal(providerLabel("strava"), "Strava");
  assert.equal(providerLabel("iets"), "iets");
});
