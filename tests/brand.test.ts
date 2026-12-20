import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BRAND } from "../src/lib/brand.ts";

// De merkkleur staat op drie plekken (CSS-tokens, brand.ts, iconenscript); ze moeten gelijk blijven.
test("brand.ts komt overeen met --color-brand-* in globals.css", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  for (const [stap, hex] of Object.entries(BRAND)) {
    assert.match(css, new RegExp(`--color-brand-${stap}: ${hex};`), `brand-${stap}`);
  }
});

test("app-iconen gebruiken brand-300 en brand-500", () => {
  const script = readFileSync("scripts/maak-app-iconen.mjs", "utf8");
  assert.match(script, new RegExp(`VAN = "${BRAND[300]}"`));
  assert.match(script, new RegExp(`NAAR = "${BRAND[500]}"`));
  assert.match(readFileSync("src/app/icon.svg", "utf8"), new RegExp(BRAND[500]));
});
