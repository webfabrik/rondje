---
title: Inzichten, records en highlights
description: Wat je ziet op Inzichten, hoe records en vorm berekend worden en wat de labels in de lijst betekenen.
order: 20
---

# Inzichten, records en highlights

Op **Inzichten** (zijbalk, of op mobiel de tab *Inzichten*) zie je in één oogopslag hoe je
ervoor staat. Alles wordt automatisch bijgehouden zodra je activiteiten binnenkomen.

## Wat staat er op de pagina?

- **Deze week, laatste 4 weken en dit jaar:** afstand, tijd en aantal activiteiten. Weken lopen van maandag t/m zondag.
- **Weken op rij actief:** hoeveel weken achter elkaar je minstens één activiteit had. Is deze week nog leeg,
  dan telt de reeks nog door tot de week voorbij is.
- **Tijd per week:** de laatste 12 weken. Ga met je muis over een staaf voor afstand en aantal.
- **Vorm:** een schatting van hoe fit en hoe moe je bent (zie hieronder).
- **Totalen per sport:** dit jaar en alles bij elkaar.
- **Records:** je snelste tijd op vaste afstanden (lopen: 400 m t/m marathon, fietsen: 5 t/m 100 km), je hoogste
  vermogen over 5 s t/m 1 uur (als je een vermogensmeter hebt), je langste activiteit en die met de meeste
  hoogtemeters. Klik op een record om de activiteit te openen.
- **Mijlpalen:** wat je al behaald hebt en het volgende doel per soort, met voortgang.

## Labels in de activiteitenlijst

| Label | Betekenis |
| --- | --- |
| **PR 10 km** (goud) | Op het moment van deze activiteit je snelste 10 km ooit, en nog steeds je beste |
| **PR 10 km** (grijs) | Was een record, maar je bent er later sneller geweest |
| **2e beste 40 km** | Nu je op één na beste tijd (alleen als je de afstand minstens 5 keer gedaan hebt) |
| **Langste rit / run** | Langer dan alle eerdere activiteiten van die sport (vanaf je 4e activiteit) |
| **Meeste hoogtemeters** | Meer klimmen dan ooit tevoren (vanaf 50 m) |

Daarnaast kun je activiteiten zelf labelen (favoriet, wedstrijd, evenement) en ziet Rondje welke rondjes je vaker deed: zie [Door je activiteiten bladeren](/help/activiteiten).

Het kleine lijntje links is je route, getekend zonder kaart. Activiteiten zonder GPS (loopband, binnen) tonen het sporticoon.

## Hoe wordt de vorm berekend?

Per activiteit berekenen we een **belasting** uit de duur en je gemiddelde hartslag (de TRIMP-methode van Banister).
Een uur rustig duren levert zo'n 60 tot 80 op, een uur hard rond de 150.

- **Fitheid** is je gemiddelde belasting van de afgelopen ~6 weken (exponentieel gewogen).
- **Vermoeidheid** is hetzelfde over de afgelopen week.
- **Vorm** = fitheid − vermoeidheid. Boven +10 ben je fris, tussen −10 en +10 in balans, tussen −30 en −10 ben je
  aan het opbouwen, daaronder is het tijd voor rust.

Stel je **maximale hartslag** en **rusthartslag** in bij [Instellingen](/instellingen) voor een betere schatting.
Zonder instelling nemen we je hoogst gemeten hartslag en een rusthartslag van 60. Activiteiten zonder hartslag
tellen als rustige duurtraining. Het is een vuistregel, geen medisch advies.

## Voor ontwikkelaars

- **Migratie** `supabase/migrations/20261216173147_insights.sql`.
- `activities.route_preview`: `{d, w, h}` SVG-pad in een vak van max. 100×100. Gezet door trigger
  `activities_route_preview` uit `activities.route` (Web Mercator, `st_simplify`). Component `components/activity/RoutePreview.tsx`.
- **Tabel `activity_bests`**: per activiteit de snelste tijd per afstand (`kind = 'distance'`, `target` in m,
  `value` in s) en het hoogste vermogen per duur (`'power'`, `target` in s, `value` in W). Gevuld door
  `compute_activity_bests()` via een trigger op `activity_streams`, dus bij elke sync en voor elke connector.
  De rekenwijze is gelijk aan `bestEfforts()` en `bestAverage()` in `src/lib/stats.ts`: pas je die aan, pas dan
  ook de SQL-functie aan. Opnieuw doorrekenen: `select public.compute_activity_bests(activity_id) from activity_streams;`
- **Views** (allemaal `security_invoker`, dus RLS geldt): `personal_records`, `activity_highlights`, `activity_weeks`.
- **Code**: `src/lib/insights.ts` (pure logica, tests in `tests/insights.test.ts`), `src/lib/insights-api.ts`
  (datatoegang), pagina `src/app/(app)/inzichten/page.tsx`, componenten in `src/components/insights/`.
- **Waarom zo?** Het dure werk (streams doorlopen) gebeurt één keer per activiteit. Rangschikken en optellen in
  views is goedkoop en altijd actueel, ook als oudere activiteiten later binnenkomen. Geen materialized views:
  die kennen geen RLS en moeten ververst worden. Wordt het te zwaar, zet `activity_highlights` en `activity_weeks`
  dan om naar tabellen die de trigger bijwerkt; de site hoeft dan niet te veranderen.
