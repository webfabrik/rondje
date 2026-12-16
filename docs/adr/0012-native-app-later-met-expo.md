# 0012. Native app later met Expo; datatoegang gedeeld via `src/lib/*-api.ts`

- Status: Geaccepteerd
- Datum: 2026-12-16

## Context

Maarten heeft Android en wil op termijn een app (cross-platform). Eerst moest de basis werken; de
website is de "webversie van de app". Maarten moet zich nog aanmelden als Android-ontwikkelaar.

## Besluit

- De app komt later, met **Expo (React Native, TypeScript)**, zodat code gedeeld kan worden met de site.
- Datatoegang staat nu al in `src/lib/*-api.ts` (`api.ts`, `profile-api.ts`, `training-api.ts`,
  `planner-api.ts`). Elke functie krijgt een Supabase-client als parameter en gebruikt geen Next.js of React.
- Pure logica (statistiek, opmaak, GPX, routing) staat los in `src/lib/` met tests.

## Gevolgen

- De app kan dezelfde functies en RLS-regels gebruiken; er is geen aparte API-server nodig.
- Discipline: geen Next-specifieke imports in `*-api.ts` of pure modules.
- Bij de start van de app: overwegen deze code naar een gedeeld pakket (monorepo) te verplaatsen; dat wordt een eigen ADR.

## Overwogen alternatieven

- **Flutter/Dart**: goede apps, maar geen code delen met de TypeScript-site.
- **Aparte REST-API**: extra laag om te onderhouden; Supabase + RLS volstaat.
