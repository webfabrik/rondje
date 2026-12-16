/** Voortgangstekst voor "volledige geschiedenis importeren". Puur, dus bruikbaar in Server én Client Components. */
import type { BackfillStatus } from "./api";
import { monthYear } from "./format";

export interface BackfillInfo {
  status: BackfillStatus;
  before: string | null;
  count: number;
}

export function backfillText(b: BackfillInfo): string {
  const n = `${b.count} ${b.count === 1 ? "activiteit" : "activiteiten"}`;
  switch (b.status) {
    case "running":
      return `Bezig: ${n} toegevoegd${b.before ? `, nu bij ${monthYear(b.before)}` : ""}. Gaat vanzelf verder, ongeveer 15 per 10 minuten.`;
    case "done":
      return `Klaar: ${n} toegevoegd. Alles wat Garmin heeft staat nu in Rondje.`;
    case "paused":
      return `Gestopt na ${n}, omdat Garmin je sleutel niet accepteerde. Plak een nieuwe sleutel en start opnieuw.`;
    default:
      return "Eerst worden alleen de laatste 90 dagen opgehaald. Hiermee haal je ook alles daarvoor binnen.";
  }
}
