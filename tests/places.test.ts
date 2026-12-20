import { test } from "node:test";
import assert from "node:assert/strict";
import { clusterPlaces, coordLabel, distanceM, farthestFromHome, placeFromName, type MapActivity } from "../src/lib/places.ts";

test("placeFromName haalt de plaats uit Garmin-namen", () => {
  assert.equal(placeFromName("Noordwijk Road Cycling"), "Noordwijk");
  assert.equal(placeFromName("Noordwijk Gravel/Unpaved Cycling"), "Noordwijk");
  assert.equal(placeFromName("Les Gets Mountain Biking"), "Les Gets");
  assert.equal(placeFromName("'s-Hertogenbosch Road Cycling"), "'s-Hertogenbosch");
  assert.equal(placeFromName("Gouda Hardlopen"), "Gouda");
  assert.equal(placeFromName("Afternoon Ride"), null);
  assert.equal(placeFromName("Evening Run"), null);
  assert.equal(placeFromName("Rondje meer"), null);
  assert.equal(placeFromName(null), null);
});

test("distanceM: Noordwijk–Leiden is ongeveer 13 km", () => {
  const d = distanceM(4.43, 52.24, 4.49, 52.16);
  assert.ok(d > 9000 && d < 11000, String(d));
});

let n = 0;
function at(lng: number, lat: number, name: string | null, sport: MapActivity["sport"] = "run"): MapActivity {
  n++;
  return {
    id: `a${n}`,
    name,
    sport,
    start_time: `2026-01-${String(n).padStart(2, "0")}T08:00:00Z`,
    distance_m: 10000,
    start_lng: lng,
    start_lat: lat,
    coords: null,
  };
}

test("clusterPlaces groepeert startpunten en kiest de meest gebruikte naam", () => {
  const acts = [
    at(4.44, 52.24, "Noordwijk Running"),
    at(4.445, 52.242, "Noordwijk Road Cycling", "ride"),
    at(4.441, 52.239, "Afternoon Run"),
    at(4.442, 52.241, "Noordwijk Hardlopen"),
    at(4.71, 52.01, "Gouda Hardlopen"),
    at(6.72, 46.16, null, "ride"),
  ];
  const places = clusterPlaces(acts);
  assert.equal(places.length, 3);
  assert.equal(places[0].name, "Noordwijk");
  assert.equal(places[0].activities, 4);
  assert.deepEqual(places[0].sports, ["run", "ride"]);
  assert.ok(places[0].radius_m >= 1000);
  assert.equal(places.find((p) => p.activities === 1 && p.lng > 6)?.name, null);
  const far = farthestFromHome(places);
  assert.ok(far && far.distance_m > 500_000, "Alpen ver van huis");
});

test("coordLabel", () => {
  assert.equal(coordLabel(4.44, 52.24), "52,240° N, 4,440° O");
});

test("clusterPlaces voegt plekken met dezelfde naam vlakbij samen", () => {
  const acts = [
    at(4.442, 52.228, "Noordwijk Road Cycling", "ride"),
    at(4.441, 52.234, "Noordwijk Running"),
    // ~5,5 km verderop, ook "Noordwijk": geen aparte plek.
    at(4.477, 52.277, "Noordwijk Road Cycling", "ride"),
    // Andere naam vlakbij blijft apart.
    at(4.489, 52.248, "Noordwijkerhout Road Cycling", "ride"),
  ];
  const places = clusterPlaces(acts);
  assert.deepEqual(
    places.map((p) => [p.name, p.activities]),
    [
      ["Noordwijk", 3],
      ["Noordwijkerhout", 1],
    ],
  );
  assert.ok(places[0].radius_m > 3000, "straal dekt ook de verre start");
});
