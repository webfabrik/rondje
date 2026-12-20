/**
 * Merkkleur van Rondje (framboos, als de Giro-trui) als hexwaarden, voor plekken waar geen Tailwind-klasse kan:
 * MapLibre-lagen, markers, SVG's en het deelkaartje (next/og).
 * Moet gelijk blijven aan `--color-brand-*` in src/app/globals.css en aan scripts/maak-app-iconen.mjs.
 */
export const BRAND = {
  50: "#fdf2f7",
  100: "#fce7f1",
  200: "#fbcfe5",
  300: "#f9a8cf",
  400: "#f472ae",
  500: "#ec4890",
  600: "#d9266f",
  700: "#bc1757",
  800: "#9b1749",
  900: "#811841",
} as const;

/** Routelijn en hover-punt op de kaart. */
export const ROUTE_COLOR = BRAND[600];
