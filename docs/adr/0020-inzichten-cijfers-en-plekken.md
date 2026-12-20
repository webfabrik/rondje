# 0020. Inzichten in drie tabs; plekken uit startpunten, namen uit activiteitnamen

- Status: Geaccepteerd
- Datum: 2026-12-20

## Context

Maarten wil ritten en runs terugvinden en getallen bekijken op basis van plaats en gemiddelde snelheid (fiets) of
tempo (lopen), en zien waar hij geweest is. Inzichten had alleen "hoe gaat het" (vorm, records, mijlpalen).
Er zijn twee soorten vragen: *hoe fit ben ik* en *wat heb ik gedaan en waar*. Het moet gratis blijven
(Vercel Hobby, Supabase Free) en we hebben geen plaatsnamen in de database.

## Besluit

- **Drie tabs** op Inzichten, elk met een eigen URL: **Fitheid** (`/inzichten`, zoals het was),
  **Cijfers** (`/inzichten/cijfers`: totalen, verdeling van gemiddelde snelheid of tempo, afstand, snelste, per jaar)
  en **Plekken** (`/inzichten/plekken`: kaart met alle routes en de plekken waar je start).
- **Terugvinden via de lijst**: een staafje of een plek linkt naar de activiteitenlijst met een filter
  (`?snelheid=25-27.5` in km/u, `?bij=lng,lat,km&plek=naam`). De database filtert (`activities_filtered`,
  `activity_speed()` en `st_dwithin` op `start_point`), zoals in ADR 0019.
- **Kaart**: `activity_map_lines()` geeft alle routes vereenvoudigd (~40 m, `st_simplify` 0,0004°, 5 decimalen),
  ~400 kB voor ~350 activiteiten. De browser haalt dat zelf op, zodat de pagina direct verschijnt.
- **Plekken** worden in de browser berekend (`src/lib/places.ts`): startpunten binnen 3 km horen bij dezelfde plek.
  De **naam** komt uit de activiteitnamen (Garmin noemt ze "Noordwijk Hardlopen"). Zonder bruikbare naam
  zoekt de browser hem op bij OpenStreetMap Nominatim (max. 15 plekken, één per seconde) en bewaart hem in
  `localStorage`.

## Gevolgen

- Geen nieuwe tabellen of achtergrondtaken; alles is altijd actueel.
- Nominatim krijgt de coördinaten van een paar startplekken te zien (zoals de kaarttegels al het kaartbeeld zien).
  Werkt Nominatim niet, dan staan er coördinaten.
- Bij duizenden activiteiten wordt de kaartdata groter: dan de tolerantie verhogen of per zoomniveau laden
  (bijvoorbeeld vector tiles uit PostGIS).
- Plaatsnamen per activiteit opslaan (bij de sync) maakt later zoeken op plaatsnaam mogelijk; nu niet nodig.

## Overwogen alternatieven

- Alles op één pagina: werd te lang, en fitheid en cijfers zijn verschillende vragen.
- Plaatsnamen opzoeken in een Edge Function en opslaan: meer werk en een externe dienst in de sync; later misschien.
- Clusteren in SQL (`st_clusterdbscan`): kan, maar de lijst met namen en sporten is in TypeScript eenvoudiger te testen.
