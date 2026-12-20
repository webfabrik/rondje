import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { marked } from "marked";
import { addHeadingIds, parseHelpDoc, slugFromFile, sortHelp, wrapTables, type HelpDoc } from "./help";

const HELP_DIR = path.join(process.cwd(), "docs", "help");

/** Alle help-onderwerpen uit docs/help, gesorteerd. Wordt bij het bouwen ingelezen. */
export async function listHelp(): Promise<HelpDoc[]> {
  "use cache";
  const files = (await readdir(HELP_DIR)).filter((f) => f.toLowerCase().endsWith(".md"));
  const docs = await Promise.all(
    files.map(async (f) => parseHelpDoc(slugFromFile(f), await readFile(path.join(HELP_DIR, f), "utf8"))),
  );
  return sortHelp(docs);
}

/** Eén onderwerp met de tekst als HTML (bron is de eigen repo, dus vertrouwd). */
export async function getHelp(slug: string): Promise<(HelpDoc & { html: string }) | null> {
  "use cache";
  const doc = (await listHelp()).find((d) => d.slug === slug);
  if (!doc) return null;
  return { ...doc, html: wrapTables(addHeadingIds(await marked.parse(doc.body, { gfm: true }))) };
}
