/**
 * Merkkleur van Rondje (geel, als de gele trui van de Tour) als hexwaarden, voor plekken waar geen Tailwind-klasse kan:
 * MapLibre-lagen, markers, SVG's en het deelkaartje (next/og).
 * Moet gelijk blijven aan `--color-brand-*` in src/app/globals.css en aan scripts/maak-app-iconen.mjs.
 */
export const BRAND = {
  50: "#fefce8",
  100: "#fef9c3",
  200: "#fef08a",
  300: "#ffe24d",
  400: "#ffd500",
  500: "#f2c200",
  600: "#ca8a04",
  700: "#a16207",
  800: "#854d0e",
  900: "#713f12",
} as const;

/** Donker "inkt" op geel: tekst, beeldmerk en de rand om de routelijn. Witte tekst op geel is onleesbaar. */
export const INK = "#18181b";

/** Routelijn en hover-punt op de kaart (geel met een donkere rand, anders verdwijnt hij op lichte kaarten). */
export const ROUTE_COLOR = BRAND[400];
export const ROUTE_CASING = INK;
