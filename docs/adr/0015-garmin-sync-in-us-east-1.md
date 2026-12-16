# 0015. Garmin-sync draait in Supabase-regio us-east-1

- Status: Geaccepteerd
- Datum: 2026-12-16

## Context

Op 16 december gaf Garmins token-endpoint (`personal.connectapi.garmin.com`) een lege 500 op geldige
sleutels als de aanvraag uit Supabase eu-central-1 (Frankfurt) of eu-west-2 (Londen) kwam. Vanuit us-east-1
gaf dezelfde sleutel gewoon een token. Een ongeldige sleutel kreeg overal een 401. Headers maakten geen verschil.
Het probleem zat dus aan Garmins Europese kant, niet bij de sleutel of onze code.

## Besluit

Alle aanroepen van `garmin-sync` (uurlijkse cron, backfill-cron, knoppen in de app) sturen `x-region: us-east-1`,
zodat de Edge Function in de VS draait. De database en opslag blijven in Frankfurt.

## Gevolgen

- De sync werkt weer; elke Garmin-aanvraag gaat via de VS, wat een paar honderd ms extra kost per databaseverzoek.
  Bij 1 run per uur is dat geen probleem.
- Activiteitendata reist via de VS naar Frankfurt. Voor een privéclubje acceptabel.
- Nieuwe aanroepen van de functie moeten de header ook meesturen (`FunctionRegion.UsEast1` in `src/lib/api.ts`,
  `x-region` in de cron-migraties).
- Opnieuw bekijken als Garmin het in Europa oplost: test dan met een echte sleutel vanuit een EU-regio.

## Overwogen alternatieven

- Afwachten tot Garmin het oplost: geen sync tot onbekende datum.
- Eigen proxy in de VS: extra dienst om te beheren; de regio-header doet hetzelfde gratis.
