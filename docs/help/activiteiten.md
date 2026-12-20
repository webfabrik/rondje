---
title: Door je activiteiten bladeren
description: Filteren, zoeken, naar een maand springen, en labels als favoriet, wedstrijd en vaker gedaan.
order: 3
---

# Door je activiteiten bladeren

De lijst op **Activiteiten** laadt eerst je 30 nieuwste activiteiten. Scroll je naar beneden, dan komen de
volgende 30 er vanzelf bij. Zo hoef je nooit door pagina's te klikken, en blijft de pagina snel, ook met
duizenden activiteiten.

## Snel naar een jaar of maand

De **tijdlijn** (op een groot scherm rechts, op je telefoon onder **Spring naar maand**) toont per jaar
hoeveel activiteiten je per maand hebt gedaan. Klik op een maand en de lijst begint daar. Vanaf daar scroll
je verder terug in de tijd, of klik je bovenaan op **Nieuwere activiteiten laden**. Met **Naar nieuwste**
ga je terug naar vandaag.

Elke maand in de lijst heeft een kopje met het aantal activiteiten en de afstand van die maand.

## Filteren en zoeken

Naast het zoekveld staat de knop **Filters**. Die klapt het filterpaneel open en weer dicht; het getal op de
knop is het aantal filters dat aan staat.

- **Zoeken**: typ een deel van de naam en druk op Enter.
- **Sport**: Fietsen, Hardlopen, Zwemmen, Wandelen, Hiken of Overig.
- **Afstand**: knoppen die passen bij de sport (bij hardlopen bv. 5–10 km, bij fietsen 50–100 km).
- **Labels**:
  - **Records**: activiteiten met een PR, of je langste of meeste hoogtemeters tot dan toe
    (zie [Inzichten](/help/inzichten)).
  - **Wedstrijden** en **Evenementen**: wat je zo hebt gemarkeerd.
  - **Favorieten**: activiteiten met een ster.
  - **Opgeslagen route**: activiteiten die een route volgen die je hebt opgeslagen.
  - **Vaker gedaan**: rondjes die je meer dan één keer hebt gedaan.

**Tik je een knop nog een keer, dan verberg je die activiteiten juist.** De knop wordt rood en doorgestreept
(met een oogje). Zo zie je bijvoorbeeld al je ritten behalve die van 50–100 km, of alles behalve wandelingen.
Een derde tik zet het filter weer uit.

Bovenaan blijft **Deze week** altijd staan, ook als je filtert. Die telt altijd al je activiteiten van deze week.

Filters kun je combineren. De tijdlijn telt dan alleen wat aan je filters voldoet: kies bijvoorbeeld
Fietsen + Wedstrijden en je ziet meteen in welke maanden je koers reed. Alles staat in het adres van de
pagina, dus je kunt een gefilterde lijst als bladwijzer bewaren. **Wis filters** zet alles terug.

## Favoriet, wedstrijd of evenement markeren

Open een activiteit. Rechtsboven staat een **ster** (favoriet) en een keuzelijst **Training / Wedstrijd /
Evenement**. Het wordt meteen opgeslagen.

Heb je in Garmin Connect een activiteit als wedstrijd, evenement of favoriet gemarkeerd, dan neemt Rondje
dat over bij nieuwe activiteiten. Wat je in Rondje aanpast, wint: Rondje zet een label dat je hebt
weggehaald niet opnieuw terug.

## Een activiteit verwijderen

Fietscomputer laten aanstaan in de auto of op de boot? Open de activiteit en kies helemaal onderaan
**Activiteit verwijderen**. Na bevestigen is hij weg, met kaart, grafieken, records en een eventuele
deellink. Je totalen, records en mijlpalen rekenen meteen zonder hem.

Rondje onthoudt dat je hem verwijderd hebt: de Garmin-sync (en het ophalen van je oude geschiedenis) haalt
hem **nooit meer opnieuw op**, ook al staat hij nog in Garmin Connect. Verwijderen kun je niet ongedaan maken.

## Vaker gedaan: hoe weet Rondje dat?

Rondje vergelijkt de GPS-lijn van elke activiteit met je andere activiteiten van dezelfde sport. Twee
activiteiten zijn hetzelfde rondje als ze ongeveer even lang zijn, binnen 500 m van elkaar starten en
minstens 85% van de lijn binnen 80 m van elkaar ligt. Een klein ommetje mag dus. Dezelfde vergelijking
koppelt activiteiten aan je opgeslagen routes.

In de lijst zie je dan bijvoorbeeld **4×**. Op de activiteitpagina staat **4× gedaan**: klik erop voor alle
keren dat je dit rondje deed, met je tijden onder elkaar.

Activiteiten zonder GPS (loopband, zwembad, binnen) doen hier niet aan mee.

## Voor ontwikkelaars

- Besluit: [ADR 0019](../adr/0019-activiteiten-bladeren.md). Migratie `20261220145116_activiteiten_bladeren.sql`.
- Kolommen `activities.favorite`, `event_type` (`race`/`event`), `route_group` (id van de eerste in de groep),
  `route_id` (opgeslagen route). `same_course()` vergelijkt twee lijnen; triggers op `activities` en `routes`
  houden groepen en routekoppeling bij. Garmin-labels komen via `extra.garminEventType`/`garminFavorite`
  (trigger `activities_garmin_labels`).
- Lijst: `search_activities(f, p_before, p_after, p_limit)` en tijdlijn: `activity_months(f)`, beide op
  `activities_filtered(f)` (security invoker, RLS geldt). `f` is jsonb, gemaakt door `filterToRpc()`.
- URL-parameters en filters: `src/lib/activity-filter.ts` (`?sport=&afstand=&toon=&q=&rondje=&tot=jjjj-mm`, verbergen met `zonder-sport=`, `zonder-afstand=` en `zonder=`).
- UI: `src/components/activities/` (`FilterBar`, `Timeline`, `ActivityFeed`), labels zetten:
  `components/activity/ActivityLabels.tsx`.
- Verwijderen: `delete_activity(p_id)` (security definer, alleen eigen activiteit) legt de bron-id vast in
  `excluded_activities` en verwijdert de rij; de site ruimt daarna het .FIT-bestand op. De connectors slaan
  uitgesloten bron-id's over via `knownSourceIds()` in `supabase/functions/_shared/store.ts`. Er is geen directe
  delete-policy op `activities` meer. Besluit: [ADR 0021](../adr/0021-activiteit-verwijderen-blijft-weg.md).
