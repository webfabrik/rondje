// Formaten van het deelkaartje (los bestand, zodat ook client-componenten het kunnen gebruiken).
export type CardFormat = "liggend" | "vierkant" | "staand";

export const CARD_FORMATS: { key: CardFormat; label: string; width: number; height: number }[] = [
  { key: "vierkant", label: "Vierkant", width: 1080, height: 1080 },
  { key: "staand", label: "Story", width: 1080, height: 1920 },
  { key: "liggend", label: "Liggend", width: 1200, height: 630 },
];

export function cardFormat(v: string | null | undefined) {
  return CARD_FORMATS.find((f) => f.key === v) ?? CARD_FORMATS[0];
}
