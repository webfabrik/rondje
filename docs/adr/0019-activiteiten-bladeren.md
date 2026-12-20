# 0019. Activiteiten bladeren: filters in de URL, oneindig scrollen met een tijdlijn, filteren in de database

- Status: Geaccepteerd
- Datum: 2026-12-20

## Context

De activiteitenlijst toonde de nieuwste 100 activiteiten. Met de volledige Garmin-geschiedenis worden dat er
duizenden. Maarten wil geen pagina's, wel oneindig scrollen, maar ook snel naar bijvoorbeeld 2017 kunnen.
Daarnaast wil hij filteren op sport, afstand, records, wedstrijd/evenement, favoriet, opgeslagen route en
rondjes die hij vaker heeft gedaan. Vercel Hobby heeft limieten, dus geen serverfunctie per extra pagina.

## Besluit

- **Oneindig scrollen met keyset-paginering** op `start_time` (30 per keer), plus een **tijdlijn** met per
  jaar het aantal activiteiten per maand. Een maand kiezen zet `?tot=jjjj-mm`; de lijst begint daar en kan
  verder terug of naar nieuwer laden. Elke maand heeft een kopje met maandtotalen.
- **Filters staan in de URL** (`sport`, `afstand`, `toon`, `q`, `rondje`) en zijn gewone links. De eerste
  pagina rendert de server; verder laden doet de browser rechtstreeks via Supabase (geen Vercel-functie).
- **Filteren gebeurt in Postgres**: `activities_filtered(f jsonb)` met daarbovenop `search_activities` (lijst)
  en `activity_months` (tijdlijn), security invoker zodat RLS geldt. Web en latere app gebruiken dezelfde
  functies en dezelfde filtervertaling (`src/lib/activity-filter.ts`).
- **Labels als kolommen** op `activities`: `favorite`, `event_type`. Garmins eventType/favoriet gaan via
  `extra` en een trigger die alleen opwaardeert, zodat wat de gebruiker zet niet wordt overschreven.
- **"Vaker gedaan" en "volgt een route" bij het opslaan**: een trigger vergelijkt een nieuwe lijn met
  bestaande (zelfde sport, afstand ±10%, start binnen 500 m, ≥85% van de lijn binnen 80 m, beide kanten op)
  en zet `route_group` / `route_id`. Zo kost filteren niets extra bij het lezen.

## Gevolgen

- De lijst blijft snel, hoe groot de geschiedenis ook wordt; de tijdlijn is één kleine groepeerquery.
- Dezelfde lijn-vergelijking kan later de basis zijn voor segmenten.
- Groepen worden bij het opslaan bepaald. Verandert de drempel, dan moeten bestaande activiteiten opnieuw
  gematcht worden (`select match_activity_course(id) from activities …`).
- Een activiteit wordt bij de eerste match aan een groep gekoppeld; groepen worden niet samengevoegd als
  een latere activiteit twee groepen zou verbinden. Prima voor nu.
- Afstandsknoppen zijn in km, ook bij imperial eenheden.

## Overwogen alternatieven

- Pagina's met nummers: Maarten wil ze niet, en springen naar een jaar blijft lastig.
- Alleen oneindig scrollen: naar 2017 scrollen is onwerkbaar.
- Offset-paginering: wordt trager en geeft dubbele/missende rijen als er tijdens het scrollen iets binnenkomt.
- Filteren met PostgREST-filters op een view: records en routes vragen subqueries, en de tijdlijn zou
  dezelfde filters nog eens moeten nadoen. Eén SQL-functie houdt dat op één plek.
- Hausdorff-afstand voor "zelfde rondje": één ommetje van een paar honderd meter brak de match al.
