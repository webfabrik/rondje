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

## Ontwikkelen

```bash
npm install
npm run dev
```
