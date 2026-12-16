# Strava Kloon

Eigen sportplatform op OpenStreetMap: activiteiten binnenhalen van je apparaten en apps, bekijken op de kaart, en later routes plannen en GPX importeren/exporteren.

## Architectuur

- **Platform:** Supabase (Postgres + PostGIS, Auth, Storage, Vault), project `strava-kloon` (eu-central-1).
- **Website:** Next.js (TypeScript) op Vercel. De native app komt later en gebruikt dezelfde API en code.
- **Connectors:** per bron één connector die naar het eigen activiteitenformaat vertaalt (`src/lib/connectors/types.ts`).
  1. Garmin via de persoonlijke Garmin API-sleutel (pull, levert .FIT).
  2. Later: andere apps (Wahoo, Polar, Coros, Suunto, ...).

## Datamodel (`supabase/migrations`)

| Tabel | Doel |
| --- | --- |
| `providers` | Bekende bronnen (`garmin`, `upload`, ...) |
| `connections` | Koppeling gebruiker ↔ bron; geheim staat in Supabase Vault, alleen de verwijzing hier |
| `activities` | Eigen activiteitenformaat met samenvatting en route (PostGIS) |
| `activity_streams` | Tijdreeksen: GPS, hoogte, hartslag, cadans, vermogen, ... |
| `sync_runs` | Logboek van synchronisaties |

Originele bestanden staan in de private storage-bucket `activity-files/<user_id>/...`.
Row Level Security: gebruikers zien alleen hun eigen data; connectors schrijven met de service role.

## Garmin-connector

- Code: `supabase/functions/_shared/garmin.ts` (API), `fit.ts` (.FIT → eigen formaat), `store.ts` (opslaan).
- Draait als Supabase Edge Function `garmin-sync` (`supabase/functions/garmin-sync`).
- Elk uur (minuut 7) via `pg_cron`; handmatig via de knop op de site (`syncGarminNow` in `src/lib/api.ts`).
- De persoonlijke Garmin API-sleutel vul je in op `/instellingen`; die gaat via `save_provider_key` rechtstreeks Supabase Vault in en is daarna niet meer leesbaar voor de site.
- Eerste keer worden de laatste 90 dagen opgehaald, maximaal 15 activiteiten per run.

## Website

Next.js (App Router) in `src/`:

- `/login` inloggen of account maken (Supabase Auth)
- `/` activiteitenlijst met afstand, tijd en tempo/snelheid
- `/activiteit/[id]` details, route op OpenStreetMap (MapLibre), hartslag- en hoogtegrafiek, .FIT-download
- `/instellingen` Garmin koppelen

De appnaam staat op één plek: `src/config.ts`.
Datatoegang staat in `src/lib/api.ts` en neemt een Supabase-client als parameter, zodat een latere Expo-app dezelfde code kan gebruiken.

## Ontwikkelen

```bash
cp .env.example .env.local
npm install
npm run dev
npm test        # connector-tests (Node 22)
```

Functie opnieuw uitrollen: `supabase functions deploy garmin-sync --no-verify-jwt`.
