import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { addHeadingIds, headingId, parseHelpDoc, slugFromFile, sortHelp, wrapTables } from "../src/lib/help.ts";

test("parseHelpDoc leest kopblok en haalt de titel weg", () => {
  const d = parseHelpDoc("x", "---\ntitle: Garmin\ndescription: Koppelen\norder: 10\n---\n\n# Garmin\n\nTekst");
  assert.equal(d.title, "Garmin");
  assert.equal(d.description, "Koppelen");
  assert.equal(d.order, 10);
  assert.equal(d.body, "Tekst");
});

test("parseHelpDoc zonder kopblok valt terug op de #-titel", () => {
  const d = parseHelpDoc("y", "# Routes\n\nUitleg");
  assert.equal(d.title, "Routes");
  assert.equal(d.order, 50);
});

test("sortHelp en slugFromFile", () => {
  assert.equal(slugFromFile("README.md"), "over-deze-help");
  assert.equal(slugFromFile("garmin.md"), "garmin");
  const sorted = sortHelp([
    { slug: "b", title: "B", description: "", order: 20 },
    { slug: "a", title: "A", description: "", order: 10 },
  ]);
  assert.deepEqual(sorted.map((d) => d.slug), ["a", "b"]);
});

test("kopjes krijgen een anker", () => {
  assert.equal(headingId("Foutmeldingen en wat je doet"), "foutmeldingen-en-wat-je-doet");
  assert.equal(headingId("Wanneer druk je op <em>Nu ophalen</em>?"), "wanneer-druk-je-op-nu-ophalen");
  assert.equal(addHeadingIds("<h2>Limieten</h2>"), '<h2 id="limieten" class="scroll-mt-20">Limieten</h2>');
});

test("elk help-bestand heeft een titel en beschrijving", () => {
  const dir = new URL("../docs/help/", import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith(".md"));
  assert.ok(files.includes("garmin.md"));
  for (const f of files) {
    const d = parseHelpDoc(slugFromFile(f), readFileSync(new URL(f, dir), "utf8"));
    assert.ok(d.title && d.description, `${f} mist title of description`);
  }
});

test("wrapTables zet tabellen in een scrollvak", () => {
  assert.equal(
    wrapTables("<p>a</p><table>\n<tr><td>x</td></tr></table><table><tr><td>y</td></tr></table>"),
    '<p>a</p><div class="help-table"><table>\n<tr><td>x</td></tr></table></div><div class="help-table"><table><tr><td>y</td></tr></table></div>',
  );
});
