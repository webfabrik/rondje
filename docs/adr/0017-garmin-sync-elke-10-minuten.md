# 0017. Garmin-sync elke 10 minuten, en terugval op de samenvatting zonder .FIT

- Status: Geaccepteerd
- Datum: 2026-12-20

## Context

Garmin stuurt geen meldingen bij een nieuwe activiteit; Rondje moet zelf vragen (ADR 0005). Tot nu toe deed de
cron dat elk uur, dus een rit verscheen tot een uur na het uploaden naar Garmin Connect. Gebruikers willen een
rit vlak na thuiskomst zien en delen.

Daarnaast stond de backfill van Maarten sinds 19 dec stil: één oude activiteit had geen .FIT-bestand in Garmins
download ("Geen .FIT-bestand in Garmin-download"). De fout brak de hele batch af, de grens schoof niet op en elke
30 minuten mislukte dezelfde batch opnieuw. Hetzelfde kon de gewone sync overkomen bij een handmatig ingevoerde
activiteit.

## Besluit

- De cron-taak `garmin-sync` draait **elke 10 minuten** (minuut 7, 17, …), tussen de backfill-runs in.
  Een run kost per koppeling één lijstverzoek; het token wordt hergebruikt (ADR 0015/tokencache).
- Kan een activiteit niet als .FIT gelezen worden (geen .FIT in de zip, onleesbaar, of 404), dan bewaren we
  **alleen de samenvatting uit Garmins lijst** (`summaryActivity`, `extra.summaryOnly`). Fouten die op Garmin
  zelf wijzen (401/403, 429, 5xx) breken de run nog steeds af, zodat we later opnieuw proberen.

## Gevolgen

- Nieuwe ritten staan binnen ~10 minuten nadat ze in Garmin Connect staan op Rondje.
- ~6 lijstverzoeken per uur per gebruiker in plaats van 1; ruim binnen wat Garmin voor persoonlijk gebruik
  verwacht. ~4.500 extra functie-aanroepen per maand (Free-quotum: 500.000).
- Activiteiten zonder .FIT hebben geen kaart of grafieken, wel afstand, tijd en hartslag.

## Overwogen alternatieven

- Elke minuut: nog sneller, maar 60 verzoeken per uur per gebruiker en meer kans op een Garmin-blokkade.
- Garmins push-notificaties: alleen in de Garmin Connect Developer Program (zakelijke goedkeuring), niet in de
  Personal API die Rondje gebruikt.
- Activiteit zonder .FIT overslaan: dan ontbreekt hij in totalen en inzichten.
