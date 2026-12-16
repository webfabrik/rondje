// Pure helpers voor locaties (geen React, geen Supabase).
import type { LngLat } from "./routing";

/**
 * Punt uit een PostGIS-kolom zoals PostgREST die teruggeeft: EWKB als hex-string
 * (standaard voor geography) of GeoJSON. Geeft null bij iets anders.
 */
export function parsePoint(value: unknown): LngLat | null {
  if (value && typeof value === "object") {
    const g = value as { type?: string; coordinates?: unknown };
    if (g.type === "Point" && Array.isArray(g.coordinates) && g.coordinates.length >= 2) {
      const [x, y] = g.coordinates as number[];
      return valid(x, y) ? [x, y] : null;
    }
    return null;
  }
  if (typeof value !== "string" || !/^[0-9a-fA-F]+$/.test(value) || value.length < 42) return null;
  const bytes = new Uint8Array(value.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  const view = new DataView(bytes.buffer);
  const le = bytes[0] === 1;
  const type = view.getUint32(1, le);
  if ((type & 0xff) !== 1) return null; // geen Point
  const offset = type & 0x20000000 ? 9 : 5; // met SRID: 4 bytes extra
  if (bytes.length < offset + 16) return null;
  const x = view.getFloat64(offset, le);
  const y = view.getFloat64(offset + 8, le);
  return valid(x, y) ? [x, y] : null;
}

function valid(x: number, y: number) {
  return Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) <= 180 && Math.abs(y) <= 90;
}
