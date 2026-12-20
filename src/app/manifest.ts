import type { MetadataRoute } from "next";
import { APP_NAME, APP_TAGLINE } from "@/config";

/**
 * Web-app-manifest: naam, icoon en startpagina als je Rondje op je telefoon installeert
 * ("Toevoegen aan startscherm"). Iconen maak je met `node scripts/maak-app-iconen.mjs`.
 * Staat in PUBLIC_PATHS van de proxy: de browser haalt het op zonder sessiecookies.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: APP_NAME,
    short_name: APP_NAME,
    description: APP_TAGLINE,
    lang: "nl",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fafafa",
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
