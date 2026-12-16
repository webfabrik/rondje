# 0014. Statistieken: beste prestaties bij sync, de rest in views

- Status: Geaccepteerd
- Datum: 2026-12-16

## Context

Rondje toont per gebruiker records (snelste 5 km, hoogste 20 min-vermogen), highlights in de
activiteitenlijst (PR, top 3, langste rit), totalen per week en een vormcurve. Daarvoor moeten de
GPS-tijdreeksen van elke activiteit doorgerekend worden; dat is duur (duizenden punten per activiteit).
Rangschikken en optellen is goedkoop. Activiteiten kunnen in willekeurige volgorde binnenkomen (eerste
sync haalt 90 dagen op, later een andere bron), dus "was dit een PR op dat moment" moet altijd kloppen.
Eisen: werkt voor elke connector, website en latere app delen het, RLS blijft gelden, gratis plan.

Opties: (a) alles live in de website uitrekenen, (b) materialized views met een cron om te verversen,
(c) bij sync in de connector (Edge Function), (d) bij sync in een database-trigger plus gewone views.

## Besluit

Optie (d):

- **Tabel `activity_bests`**, gevuld door een trigger op `activity_streams` (`compute_activity_bests`).
  Het dure werk gebeurt één keer per activiteit, in de database, voor elke connector die streams opslaat.
  De rekenwijze is gelijk aan `bestEfforts()`/`bestAverage()` in `src/lib/stats.ts`.
- **Views met `security_invoker`** voor wat goedkoop is: `personal_records`, `activity_highlights`
  (vensterfuncties: beter dan alles daarvoor, huidige rang) en `activity_weeks` (weektotalen).
- **`activities.route_preview`**: klein SVG-pad, door een trigger uit de PostGIS-route gemaakt, zodat de
  lijst een routelijntje toont zonder kaarttegels.
- Vorm (fitheid/vermoeidheid) en mijlpalen rekent `src/lib/insights.ts` uit de weektotalen en de
  activiteiten van de laatste ~7 maanden; dat is weinig data en puur rekenwerk.

Niet gekozen: materialized views (geen RLS, verversen nodig), alles live in de website (streams van alle
activiteiten ophalen per paginabezoek), en rekenen in de Edge Function (alleen Garmin, dubbele code).

## Gevolgen

- Records en highlights zijn altijd actueel, ook als een oudere activiteit later binnenkomt.
- De SQL-functie en `stats.ts` moeten gelijk blijven; wie de ene aanpast, past de andere aan.
- Opnieuw doorrekenen kan met één query (`select compute_activity_bests(activity_id) from activity_streams`).
- De views rekenen per verzoek over alle activiteiten van één gebruiker. Prima voor duizenden
  activiteiten; wordt het te zwaar, dan worden `activity_highlights` en `activity_weeks` tabellen die de
  trigger bijwerkt, zonder dat de website verandert.
