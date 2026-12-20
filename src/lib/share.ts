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

/** Web-Mercator, genormaliseerd naar 0..1 (zelfde projectie als de kaarttegels). */
export function mercator(lng: number, lat: number): [number, number] {
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return [(lng + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
}

/**
 * Hoe de kaart op het kaartje ligt: pixel = mercator * scale + offset. `zoom` is de (gebroken)
 * kaartzoom waarbij 1 tegel 256 px is. Zo vallen route en kaarttegels precies over elkaar.
 */
export interface MapView {
  zoom: number;
  scale: number;
  ox: number;
  oy: number;
}

/** Kaartbeeld waarin de route past en gecentreerd staat in `box`, of null zonder genoeg punten. */
export function fitView(lat: (number | null)[] | null, lng: (number | null)[] | null, box: Box, maxZoom = 16): MapView | null {
  if (!lat || !lng) return null;
  let [minX, minY, maxX, maxY, n] = [Infinity, Infinity, -Infinity, -Infinity, 0];
  for (let i = 0; i < Math.min(lat.length, lng.length); i++) {
    const la = lat[i];
    const lo = lng[i];
    if (la == null || lo == null) continue;
    const [x, y] = mercator(lo, la);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    n++;
  }
  if (n < 2) return null;
  const scale = Math.min(box.w / Math.max(maxX - minX, 1e-12), box.h / Math.max(maxY - minY, 1e-12), 256 * 2 ** maxZoom);
  return {
    zoom: Math.log2(scale / 256),
    scale,
    ox: box.x + box.w / 2 - ((minX + maxX) / 2) * scale,
    oy: box.y + box.h / 2 - ((minY + maxY) / 2) * scale,
  };
}

/** SVG-pad van de route in een kaartbeeld. Ontbrekende punten breken de lijn. Hooguit `max` punten. */
export function projectedPath(lat: (number | null)[], lng: (number | null)[], view: MapView, max = 600): string | null {
  const n = Math.min(lat.length, lng.length);
  const step = Math.max(1, Math.ceil(n / max));
  let d = "";
  let pen = false;
  let count = 0;
  for (let i = 0; i < n; i += step) {
    const la = lat[i];
    const lo = lng[i];
    if (la == null || lo == null) {
      pen = false;
      continue;
    }
    const [mx, my] = mercator(lo, la);
    d += `${pen ? "L" : "M"}${(mx * view.scale + view.ox).toFixed(1)} ${(my * view.scale + view.oy).toFixed(1)}`;
    pen = true;
    count++;
  }
  return count >= 2 ? d : null;
}

/**
 * SVG-pad van de route, passend en gecentreerd in `box` (Web-Mercator, net als de kaart).
 * Ontbrekende punten breken de lijn. Hooguit `max` punten.
 */
export function routePath(lat: (number | null)[] | null, lng: (number | null)[] | null, box: Box, max = 600): string | null {
  const view = fitView(lat, lng, box);
  return view && lat && lng ? projectedPath(lat, lng, view, max) : null;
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
