# 0006. Routes berekenen in de browser met Valhalla, terugval OSRM

- Status: Geaccepteerd (vervangt de eerdere opzet met BRouter via `/api/route`)
- Datum: 2026-12-16

## Context

De routebouwer is het belangrijkste onderdeel en moet aanvoelen als Strava: punten klikken en
slepen, direct een lijn zien. Eerst liep routing via BRouter (brouter.de) achter een Vercel-functie
`/api/route`. Dat was traag (1,4 tot 9 s per stuk) en elke berekening kostte een Vercel-functie-aanroep
plus de wachttijd.

## Besluit

- De **browser** roept de router rechtstreeks aan (CORS); er is geen Vercel-functie meer voor routing.
- Hoofdrouter: **Valhalla** op `valhalla1.openstreetmap.de` (FOSSGIS, gratis, geen sleutel): ±100 ms,
  met hoogte en ondergrond. Terugval na 1,5 s: **OSRM** (`routing.openstreetmap.de`).
- Per stuk tussen twee punten (`LegRouter`) met een cache (`LegCache`); nieuwe router = nieuw bestand
  in `src/lib/routers/`.

## Gevolgen

- **Kost nul Vercel-functie-aanroepen**, hoe vaak je ook sleept. Rekenvoorbeeld: 10 gebruikers die elk
  5 routes per week maken met ±40 herberekeningen per route geven ±8.700 routeringsverzoeken per maand,
  die allemaal bij FOSSGIS landen en niet bij Vercel. Alleen het laden en opslaan van pagina's telt bij
  Vercel (enkele aanroepen per bezoek, ver onder de 1 miljoen per maand van Hobby).
- We leunen op een gratis community-server zonder SLA en met een fair-use-beleid: bij intensief gebruik
  netjes blijven, of overstappen. Groeipad: Stadia Maps (dezelfde Valhalla-API, sleutel met
  domeinrestrictie) of een eigen Valhalla.
- Valhalla snapt soms ver weg (bv. een veerboot); meer dan 1 km van een punt telt als "geen route".

## Overwogen alternatieven

- **BRouter via Vercel-functie**: traag, en kost functie-aanroepen.
- **GraphHopper** (500 verzoeken/dag, niet-commercieel) en **OpenRouteService** (2.000/dag, 40/min):
  te krap voor slepen met live herberekenen.
