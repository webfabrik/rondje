# 0005. Garmin via de persoonlijke API, geen Health Connect of Apple Health

- Status: Geaccepteerd
- Datum: 2026-12-16

## Context

De eerste wens: runs en ritten automatisch binnenhalen van Garmin, inclusief GPS-route.
Opties waren een telefoon-app die via Health Connect (Android) of Apple Health leest, of
rechtstreeks bij Garmin ophalen. Garmin stuurt de GPS-route niet mee naar Apple Health, en
voor Health Connect is dat niet bevestigd. De officiële Garmin Connect Developer Program-API
vraagt een zakelijke aanvraag.

## Besluit

- Geen Health Connect of Apple Health. Rondje koppelt per bron met een eigen **connector** die naar
  ons eigen activiteitenformaat vertaalt (`src/lib/connectors/types.ts`, `supabase/functions/_shared/`).
- Eerste connector: de **Garmin Personal API**. Elke gebruiker maakt in Garmin Connect een eigen
  sleutel; die gaat via `save_provider_key` direct Supabase Vault in.
- `garmin-sync` (Edge Function) draait elk uur via pg_cron en op de knop "Nu ophalen"; haalt
  activiteiten als JSON en .FIT (met GPS, hartslag, vermogen, ...).

## Gevolgen

- Volledige data inclusief GPS, zonder telefoon-app.
- Pull-only (geen webhooks): nieuwe activiteiten verschijnen binnen een uur of na "Nu ophalen".
- De persoonlijke API is bedoeld voor je eigen account; voor een groter publiek is het Garmin
  Developer Program nodig.
- Andere bronnen (Wahoo, Polar, Coros, Suunto, uploads) komen als losse connectors.

## Overwogen alternatieven

- **Health Connect / Apple Health via eigen app**: geen GPS-route van Garmin, en vereist eerst een app.
- **Betaalde sync-app** (bv. Health Auto Export): kosten per gebruiker en afhankelijk van derden.
