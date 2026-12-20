# 0022. Kaarten: vectorkaart van OpenFreeMap, deelkaartje tekent zijn kaart zelf

- Status: Geaccepteerd
- Datum: 2026-12-20

## Context

De kaarten gebruikten de standaard OSM-rastertegels. Maarten vond die druk en de kleuren lelijk, zeker nu de
routelijn Tour-geel is: het geel verdwijnt tussen de gele en oranje wegen. Het deelkaartje had helemaal geen kaart,
alleen de routelijn. Eisen: gratis, geen sleutel in de repo (ADR 0009), geen extra diensten om te beheren.

Vergeleken (voorbeelden met een echte rit): OpenFreeMap (Positron, Liberty, Bright, Dark), VersaTiles (Neutrino,
Graybeard, Colorful, Eclipse) en CARTO (Voyager, Dark Matter). Maarten koos **Liberty**: rustige kleuren met
details, à la Komoot. CARTO-rastertegels tonen inmiddels een "API KEY REQUIRED"-watermerk, dus CARTO valt af.

## Besluit

- **App-kaarten** gebruiken de vectorstijl `https://tiles.openfreemap.org/styles/liberty` (MapLibre).
  Fietskaart, Hoogtelijnen en Luchtfoto blijven rasteralternatieven; die komen als laag over de vectorkaart en de
  vectorlagen gaan dan uit (`applyBasemap`). Laadt de vectorstijl niet, dan valt de kaart terug op OSM-raster
  (`withFallback`), zodat de route altijd te zien is.
- **Deelkaartje** (next/og kan geen MapLibre draaien): `src/lib/share-map.ts` haalt dezelfde vectortegels van
  OpenFreeMap op (hooguit 16 per kaartje, tot zoom 14), decodeert ze met `@mapbox/vector-tile` en tekent water, groen
  en wegen als SVG in de eigen kleuren van het thema (donker of licht). Elke tegel wordt op zijn vak afgesneden,
  anders zie je naden. Route en kaart gebruiken dezelfde Web-Mercator-projectie (`fitView` in `share.ts`).
  Lukt het ophalen niet, dan krijgt het kaartje alleen de route.

## Gevolgen

- Geen sleutel, geen limiet, geen kosten. Wel afhankelijk van één gratis dienst; OpenFreeMap kun je zelf hosten
  als dat ooit nodig is.
- Het deelkaartje doet een paar extra verzoeken naar OpenFreeMap; de respons wordt 5 minuten gecachet (CDN).
- Vermelding © OpenMapTiles © OpenStreetMap staat op de kaart en op het kaartje.

## Overwogen alternatieven

- CARTO-basemaps: watermerk op rastertegels zonder sleutel, gratis tot 75.000 kaartweergaven per maand.
- MapTiler / Stadia / Protomaps-API: sleutel nodig.
- Kaartje in de browser tekenen (MapLibre op een canvas): werkt niet voor linkpreviews (`opengraph-image`).
- Server-side MapLibre (maplibre-gl-native): zwaar binair pakket, past slecht op Vercel Hobby.
