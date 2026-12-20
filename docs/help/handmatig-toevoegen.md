---
title: Handmatig een activiteit toevoegen
description: Een les in de sportschool, een rit zonder horloge of iets anders zelf invullen, eventueel met een route.
order: 4
---

# Handmatig een activiteit toevoegen

Niet alles komt van je horloge. Een les in de sportschool, krachttraining, of een rit waarbij je vergat op
start te drukken: die voeg je zelf toe.

## Zo werkt het

1. Tik op het **plusje** in de kopbalk (op je telefoon bovenaan, op een groot scherm naast het logo).
2. Kies wat je hebt gedaan: hardlopen, fietsen, wandelen, hiken, zwemmen, loopband, binnen fietsen,
   krachttraining, cardio/sportschool, crosstrainer, roeien binnen, yoga of overig.
3. Vul datum, starttijd en duur in. De rest is optioneel: afstand, hoogtemeters, hartslag, calorieën en een
   notitie (bijvoorbeeld welke les of oefeningen).
4. Laat je de naam leeg, dan krijgt de activiteit een naam als *Krachttraining* of *Hardlopen 's avonds*.
5. **Activiteit opslaan**. Je komt meteen op de pagina van de activiteit.

Een handmatige activiteit telt overal mee: in de lijst, de weektotalen en Inzichten. Op de activiteit staat
het label **Handmatig**.

## Met een route

Bij buitensporten (hardlopen, fietsen, wandelen, hiken) kun je er een route aan hangen:

- **Opgeslagen route**: kies een route die je al hebt.
- **Route tekenen**: je gaat naar de routebouwer. Teken de route en tik op **Route gebruiken**. Je komt
  terug in het formulier, met alles wat je al had ingevuld en de nieuwe route gekozen. De route staat daarna
  ook gewoon bij je routes.

Laat je afstand en hoogtemeters leeg, dan neemt Rondje die van de route. Op de activiteit zie je de route op
de kaart met het hoogteprofiel. Omdat er geen metingen per seconde zijn, telt een handmatige activiteit niet
mee voor beste tijden (zoals je snelste 5 km).

## Voor ontwikkelaars

- Pagina `/activiteit/nieuw` (`src/app/(app)/activiteit/nieuw/page.tsx`), formulier
  `src/components/activity/ManualActivityForm.tsx`, soorten en controle in `src/lib/manual-activity.ts`
  (tests in `tests/manual-activity.test.ts`).
- Opslaan via de databasefunctie `create_manual_activity(p jsonb)` (security definer, controleert zelf
  `auth.uid()`, waarden en of de route van jou is). Er is bewust geen insert-policy op `activities`.
  Bron `provider_id = 'manual'`, `source_id` is een willekeurige uuid, de notitie staat in `extra.note`.
- Soorten gebruiken dezelfde `sub_sport`-waarden als Garmin (`strengthTraining`, `indoor_cycling`, ...),
  zodat labels en filters overal gelijk zijn. Nederlandse namen: `subSport()` in `ActivityStats.tsx`.
- Met route: de lijn, het startpunt, afstand en hoogtemeters komen uit `routes`, en `route_id` wijst naar
  die route. De detailpagina toont die route met `RouteView` als er geen tijdreeksen zijn.
- Routebouwer met `?voor=activiteit`: de opslaanknop heet **Route gebruiken** en stuurt terug naar
  `/activiteit/nieuw?route=<id>`. Het half ingevulde formulier staat zolang in `sessionStorage`.
