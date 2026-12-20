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

/** Thema van het kaartje: donker (kaart over het hele kaartje) of licht (wit vlak met cijfers). */
export type CardTheme = "donker" | "licht";

export const CARD_THEMES: { key: CardTheme; label: string }[] = [
  { key: "donker", label: "Donker" },
  { key: "licht", label: "Licht" },
];

export function cardTheme(v: string | null | undefined): CardTheme {
  return v === "licht" ? "licht" : "donker";
}
