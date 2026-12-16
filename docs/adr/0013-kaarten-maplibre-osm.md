# 0013. Kaarten met MapLibre en OpenStreetMap-tegels

- Status: Geaccepteerd
- Datum: 2026-12-16

## Context

Rondje is gebouwd op OpenStreetMap. Kaarten moeten gratis zijn, zonder sleutel, en vlot werken met
slepen en grote routes.

## Besluit

- **MapLibre GL** (open source) voor alle kaarten (`components/route-editor/`, `components/activity/`).
- Rastertegels van OSM, CyclOSM, OpenTopoMap, PDOK-luchtfoto en Waymarked Trails (`src/lib/map-styles.ts`).
- Zoeken op plaatsnaam via Photon.

## Gevolgen

- Geen kosten of sleutels; de tegelservers hebben fair-use-beleid (geen massaal ophalen, bronvermelding tonen).
- Bij groei: eigen of betaalde tegels (bv. MapTiler, Stadia, Protomaps) zonder de kaartcode te wijzigen.

## Overwogen alternatieven

- Google Maps / Mapbox: sleutel en kosten per kaartweergave.
- Leaflet: eenvoudiger, maar minder soepel met veel interactie en vectorlagen.
