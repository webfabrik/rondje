# Architectuurbeslissingen (ADR's)

Hier leggen we vast **wat** we besloten hebben, **waarom**, en wat het kost. Zo hoeven we
een keuze niet opnieuw uit te zoeken, en weet iedereen (ook een AI-assistent) waar de grenzen liggen.

## Afspraak

- Elke nieuwe architectuurkeuze krijgt een ADR in dezelfde PR als de code: een nieuwe dienst of
  provider, waar data staat, hoe we authenticeren, wat er in de pipeline zit, of een keuze die
  lastig terug te draaien is.
- Nieuw bestand: `NNNN-korte-titel.md`, kopieer [`template.md`](template.md), volgende vrije nummer.
- Een ADR pas je niet achteraf inhoudelijk aan. Verandert de keuze? Schrijf een nieuwe ADR en zet
  bij de oude `Status: Vervangen door [NNNN](...)`.
- Status: `Voorgesteld`, `Geaccepteerd`, `Vervangen door …` of `Vervallen`.

## Overzicht

| Nr | Beslissing | Status |
| --- | --- | --- |
| [0001](0001-adrs-bijhouden.md) | We houden architectuurbeslissingen bij in ADR's | Geaccepteerd |
| [0002](0002-supabase-als-platform.md) | Data, auth en connectors in Supabase, niet bij Vercel | Geaccepteerd |
| [0003](0003-nextjs-op-vercel-hobby.md) | Website in Next.js op Vercel Hobby | Geaccepteerd |
| [0004](0004-alleen-main-deployen.md) | Alleen `main` deployen; PR's controleren met GitHub Actions | Geaccepteerd |
| [0005](0005-garmin-personal-api.md) | Garmin via de persoonlijke API, geen Health Connect/Apple Health | Geaccepteerd |
| [0006](0006-routing-in-de-browser-valhalla.md) | Routes berekenen in de browser met Valhalla, terugval OSRM | Geaccepteerd |
| [0007](0007-alleen-op-uitnodiging.md) | Alleen op uitnodiging, met deelbare uitnodigingslink | Geaccepteerd |
| [0008](0008-service-role-alleen-in-edge-functions.md) | Geen service-role-sleutel in Vercel; beheeracties via Edge Functions | Geaccepteerd |
| [0009](0009-geen-geheimen-in-de-repo.md) | Geen geheimen in de repo: gitleaks, pre-commit hook, push protection | Geaccepteerd |
| [0010](0010-beveiliging-van-afhankelijkheden.md) | Afhankelijkheden bewaken: Dependabot, npm audit, dependency review, CodeQL | Geaccepteerd |
| [0011](0011-e2e-tests-met-playwright.md) | Functionele tests met Playwright tegen een nep-Supabase | Geaccepteerd |
| [0012](0012-native-app-later-met-expo.md) | Native app later met Expo; datatoegang gedeeld via `src/lib/*-api.ts` | Geaccepteerd |
| [0013](0013-kaarten-maplibre-osm.md) | Kaarten met MapLibre en OpenStreetMap-tegels | Geaccepteerd |
| [0014](0014-statistieken-in-de-database.md) | Statistieken: beste prestaties bij sync (trigger), records en totalen in views | Geaccepteerd |
| [0015](0015-garmin-sync-in-us-east-1.md) | Garmin-sync draait in Supabase-regio us-east-1 (EU kreeg 500's van Garmin) | Geaccepteerd |
| [0016](0016-volledige-geschiedenis-zonder-fit.md) | Volledige Garmin-geschiedenis in batches, zonder oude .FIT-bestanden | Geaccepteerd |
| [0017](0017-garmin-sync-elke-10-minuten.md) | Garmin-sync elke 10 minuten; activiteit zonder .FIT als samenvatting | Geaccepteerd |
| [0018](0018-openbare-deellinks.md) | Openbare deellinks met geheim token; de database filtert wat gedeeld wordt | Geaccepteerd |
| [0019](0019-activiteiten-bladeren.md) | Activiteiten bladeren: filters in de URL, oneindig scrollen met tijdlijn, filteren in de database | Geaccepteerd |
| [0020](0020-inzichten-cijfers-en-plekken.md) | Inzichten in tabs Fitheid, Cijfers, Plekken; plekken uit startpunten, namen uit activiteitnamen | Geaccepteerd |
| [0021](0021-activiteit-verwijderen-blijft-weg.md) | Activiteit verwijderen via `delete_activity`, uitsluitlijst zodat de sync hem nooit opnieuw ophaalt | Geaccepteerd |
| [0022](0022-kaarten-openfreemap.md) | Kaarten: vectorkaart van OpenFreeMap; het deelkaartje tekent zijn kaart zelf uit dezelfde tegels | Geaccepteerd |
| [0023](0023-inloggen-met-google.md) | Inloggen met Google naast wachtwoord, alleen voor genodigden | Geaccepteerd |
| [0025](0025-polar-via-accesslink.md) | Polar via AccessLink v3 met OAuth2, elke 15 minuten ophalen | Geaccepteerd |
| [0026](0026-wahoo-via-cloud-api.md) | Wahoo via de Cloud API: webhook voor nieuwe ritten, lijst voor geschiedenis en als vangnet | Geaccepteerd |
