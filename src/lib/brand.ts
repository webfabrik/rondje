/**
 * Merkkleur van Rondje (petrol) als hexwaarden, voor plekken waar geen Tailwind-klasse kan:
 * MapLibre-lagen, markers, SVG's en het deelkaartje (next/og).
 * Moet gelijk blijven aan `--color-brand-*` in src/app/globals.css en aan scripts/maak-app-iconen.mjs.
 */
export const BRAND = {
  50: "#effcfb",
  100: "#d0f5f2",
  200: "#a2eae6",
  300: "#67d6d3",
  400: "#2fb9ba",
  500: "#159a9e",
  600: "#0f7c82",
  700: "#11636a",
  800: "#144f56",
  900: "#154349",
} as const;

/** Routelijn en hover-punt op de kaart. */
export const ROUTE_COLOR = BRAND[600];
