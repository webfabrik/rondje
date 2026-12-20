/**
 * Help-onderwerpen: pure logica (geen fs, geen React), zodat het te testen is.
 * De bestanden zelf staan in docs/help/*.md; zie docs/help/README.md.
 */

export interface HelpMeta {
  slug: string;
  title: string;
  description: string;
  order: number;
}

export interface HelpDoc extends HelpMeta {
  /** Markdown zonder kopblok en zonder de eerste # titel (die toont de pagina zelf). */
  body: string;
}

/** Leest het kopblok (--- key: value ---) en haalt de eerste #-titel uit de tekst. */
export function parseHelpDoc(slug: string, source: string): HelpDoc {
  let text = source.replace(/\r\n/g, "\n");
  const meta: Record<string, string> = {};
  const fm = /^---\n([\s\S]*?)\n---\n?/.exec(text);
  if (fm) {
    for (const line of fm[1].split("\n")) {
      const m = /^(\w+):\s*(.*)$/.exec(line.trim());
      if (m) meta[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
    text = text.slice(fm[0].length);
  }
  const h1 = /^\s*#\s+(.+)\n/.exec(text);
  if (h1) text = text.slice(h1[0].length);
  const order = Number(meta.order);
  return {
    slug,
    title: meta.title || h1?.[1].trim() || slug,
    description: meta.description ?? "",
    order: Number.isFinite(order) ? order : 50,
    body: text.trim(),
  };
}

export function sortHelp<T extends HelpMeta>(docs: T[]): T[] {
  return [...docs].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, "nl"));
}

/** Bestandsnaam -> slug: README wordt "over-deze-help", de rest de naam zonder .md. */
export function slugFromFile(file: string): string {
  const base = file.replace(/\.md$/i, "");
  return base.toLowerCase() === "readme" ? "over-deze-help" : base.toLowerCase();
}

/** Anker voor een kopje: "Foutmeldingen en wat je doet" -> "foutmeldingen-en-wat-je-doet". */
export function headingId(text: string): string {
  return text
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z#0-9]+;/gi, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Geef h2/h3 in gegenereerde HTML een id, zodat je ernaar kunt linken (/help/garmin#limieten). */
export function addHeadingIds(html: string): string {
  return html.replace(/<h([23])>(.*?)<\/h\1>/g, (_, level: string, inner: string) => {
    const id = headingId(inner);
    return `<h${level} id="${id}" class="scroll-mt-20">${inner}</h${level}>`;
  });
}

/**
 * Zet elke tabel in een eigen scrollvak. Een tabel met `display: block` zelf laten scrollen lekt op mobiel
 * toch breedte naar de pagina (horizontale scrollbalk); een gewone div als scrollvak doet dat niet.
 */
export function wrapTables(html: string): string {
  return html.replace(/<table>([\s\S]*?)<\/table>/g, '<div class="help-table"><table>$1</table></div>');
}
