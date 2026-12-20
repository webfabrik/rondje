// Delen van activiteiten: welke gegevens een deellink toont en het tekenen van het deelkaartje.
// Pure logica (geen React, geen Supabase); de database filtert zelf wat niet gedeeld wordt
// (get_shared_activity), dit bestand beschrijft de keuzes en helpt bij de weergave.

export type ShareField =
  | "map"
  | "start_time"
  | "speed"
  | "elevation"
  | "heart_rate"
  | "power"
  | "cadence"
  | "calories"
  | "temperature"
  | "charts"
  | "splits";

/** Alle keuzes, in de volgorde van het instellingenscherm. Afstand en tijd deel je altijd. */
export const SHARE_FIELDS: { key: ShareField; label: string; hint?: string }[] = [
  { key: "map", label: "Kaart en route" },
  { key: "start_time", label: "Starttijd", hint: "Anders alleen de datum" },
  { key: "speed", label: "Snelheid en tempo" },
  { key: "elevation", label: "Hoogtemeters en hoogteprofiel" },
  { key: "heart_rate", label: "Hartslag en zones" },
  { key: "power", label: "Vermogen" },
  { key: "cadence", label: "Cadans" },
  { key: "calories", label: "Calorieën" },
  { key: "temperature", label: "Temperatuur" },
  { key: "charts", label: "Grafieken" },
  { key: "splits", label: "Splits en beste prestaties" },
];

export const ALL_SHARE_FIELDS: ShareField[] = SHARE_FIELDS.map((f) => f.key);

/** Velden uit het profiel (null = alles) als set; onbekende waarden vallen weg. */
export function shareFieldSet(fields: readonly string[] | null | undefined): Set<ShareField> {
  if (fields == null) return new Set(ALL_SHARE_FIELDS);
  return new Set(fields.filter((f): f is ShareField => (ALL_SHARE_FIELDS as string[]).includes(f)));
}

/** Wat het profiel opslaat: null als alles aan staat (dan komen nieuwe velden er vanzelf bij). */
export function shareFieldsToStore(selected: Iterable<ShareField>): ShareField[] | null {
  const set = new Set(selected);
  if (ALL_SHARE_FIELDS.every((f) => set.has(f))) return null;
  return ALL_SHARE_FIELDS.filter((f) => set.has(f));
}

/** Korte omschrijving voor de deelknop: "Alles" of "7 van 11 onderdelen". */
export function shareSummary(fields: readonly string[] | null | undefined): string {
  const n = shareFieldSet(fields).size;
  return n === ALL_SHARE_FIELDS.length ? "Alles" : `${n} van ${ALL_SHARE_FIELDS.length} onderdelen`;
}

export function shareUrl(origin: string, token: string) {
  return `${origin.replace(/\/$/, "")}/deel/${encodeURIComponent(token)}`;
}

/** Tokens zijn base64url (16 tekens); alles wat daar niet op lijkt hoeft de database niet te zien. */
export const isShareToken = (t: string) => /^[A-Za-z0-9_-]{8,64}$/.test(t);

// ---------- Tekenen (deelkaartje) ----------

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * SVG-pad van de route, passend en gecentreerd in `box` (zelfde schaal voor x en y,
 * breedtegraad gecorrigeerd). Ontbrekende punten breken de lijn. Hooguit `max` punten.
 */
export function routePath(lat: (number | null)[] | null, lng: (number | null)[] | null, box: Box, max = 600): string | null {
  if (!lat || !lng) return null;
  const pts: ([number, number] | null)[] = [];
  const n = Math.min(lat.length, lng.length);
  const step = Math.max(1, Math.ceil(n / max));
  for (let i = 0; i < n; i += step) {
    const la = lat[i];
    const lo = lng[i];
    pts.push(la == null || lo == null ? null : [lo, la]);
  }
  const ok = pts.filter((p): p is [number, number] => p != null);
  if (ok.length < 2) return null;
  const midLat = ok.reduce((s, p) => s + p[1], 0) / ok.length;
  const kx = Math.cos((midLat * Math.PI) / 180);
  const xs = ok.map((p) => p[0] * kx);
  const ys = ok.map((p) => -p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const spanX = maxX - minX || 1e-9;
  const spanY = maxY - minY || 1e-9;
  const scale = Math.min(box.w / spanX, box.h / spanY);
  const offX = box.x + (box.w - spanX * scale) / 2;
  const offY = box.y + (box.h - spanY * scale) / 2;
  let d = "";
  let pen = false;
  for (const p of pts) {
    if (!p) {
      pen = false;
      continue;
    }
    const x = offX + (p[0] * kx - minX) * scale;
    const y = offY + (-p[1] - minY) * scale;
    d += `${pen ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    pen = true;
  }
  return d;
}

/** Gesloten SVG-pad van het hoogteprofiel (vlak onder de lijn) in `box`, of null. */
export function elevationPath(alt: (number | null)[] | null, box: Box, max = 300): string | null {
  if (!alt) return null;
  const step = Math.max(1, Math.ceil(alt.length / max));
  const vals: number[] = [];
  for (let i = 0; i < alt.length; i += step) {
    const v = alt[i];
    if (v != null) vals.push(v);
  }
  if (vals.length < 2) return null;
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = Math.max(hi - lo, 20); // vlakke ritten niet opblazen
  const pts = vals.map((v, i) => [
    box.x + (i / (vals.length - 1)) * box.w,
    box.y + box.h - ((v - lo) / span) * box.h,
  ]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  return `${line}L${box.x + box.w} ${box.y + box.h}L${box.x} ${box.y + box.h}Z`;
}
