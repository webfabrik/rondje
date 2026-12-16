# 0003. Website in Next.js op Vercel Hobby

- Status: Geaccepteerd
- Datum: 2026-12-16

## Context

We wilden eerst een website (de "webversie van de app"), in TypeScript zodat code later in een
Expo-app hergebruikt kan worden. Klein en gratis beginnen; Maarten twijfelde tussen Vercel,
Hostinger, AWS, GCP en Azure. Geen PHP.

## Besluit

Next.js (App Router, `cacheComponents`) in `src/`, gehost op Vercel Hobby (gratis), op
`rondje.webfabrik.nl` (DNS bij mijn.host).

## Gevolgen

- Gratis, automatische https en deploys vanaf GitHub.
- Hobby-limieten (per maand): 1 miljoen functie-aanroepen, 4 uur actieve CPU, 100 GB data-overdracht,
  100 deployments per dag; alleen niet-commercieel gebruik. Daarom: geen zwaar werk in Vercel-functies
  (routing in de browser, zie [0006](0006-routing-in-de-browser-valhalla.md); sync in Supabase, zie
  [0002](0002-supabase-als-platform.md)) en weinig deployments (zie [0004](0004-alleen-main-deployen.md)).
- Rekenvoorbeeld: een paginabezoek kost grofweg 1 à 3 functie-aanroepen (proxy + render). Tien
  actieve gebruikers met elk 50 pagina's per dag is ±45.000 aanroepen per maand: ruim 4% van de limiet.
- Deze Next-versie wijkt af van oudere documentatie; lees `node_modules/next/dist/docs/`.
- Overstap naar Vercel Pro ($20 per maand per persoon) of een andere host blijft mogelijk.

## Overwogen alternatieven

- **Hostinger** e.d.: vooral PHP/statisch, geen goede Next.js-ondersteuning.
- **AWS/GCP/Azure**: krachtig, maar meer inrichting en kans op onverwachte kosten.
- **Netlify/Cloudflare Pages**: vergelijkbaar; Vercel is de referentie voor Next.js.
