---
title: Polar koppelen en synchroniseren
description: Zo koppel je Polar Flow, wat er wel en niet meekomt, en wat je doet bij een foutmelding.
order: 11
---

# Polar koppelen en synchroniseren

Rondje haalt je trainingen op uit Polar Flow. Je logt in bij Polar en geeft toestemming; een sleutel is niet nodig.

## Koppelen

1. Ga naar [Instellingen → Koppelingen](/instellingen#koppelingen) en klik op **Polar koppelen**. Zie je die knop niet,
   dan staat Polar nog niet aan in Rondje.
2. Log in bij Polar en geef toestemming.
3. Je komt vanzelf terug in Rondje. Nieuwe trainingen komen daarna automatisch binnen.

## Wat komt er binnen?

- **Alleen trainingen van ná het koppelen.** Polar geeft oudere trainingen niet door. Koppel dus vóór je volgende
  training.
- Rondje kijkt **elke 15 minuten**. Je horloge moet eerst met de Polar Flow-app hebben gesynchroniseerd.
- Met **Nu ophalen** (het ophaal-icoon, of bij *Jij*) kijkt Rondje meteen bij al je gekoppelde bronnen.
- Lukt het ophalen een tijd niet, dan heb je 30 dagen: zo lang houdt Polar een training voor ons beschikbaar.
- Route, hartslag, snelheid en hoogte komen mee als Polar ze heeft. Heeft een training geen bestand, dan zie je
  alleen de samenvatting.
- Staat dezelfde activiteit al in Rondje vanuit een andere bron (begonnen binnen 10 minuten), dan slaat Rondje de
  Polar-versie over. Komt de andere bron later binnen, dan zie je ze allebei; verwijder er dan één.

## Foutmeldingen en wat je doet

| Melding | Wat er aan de hand is | Wat jij doet |
| --- | --- | --- |
| *Rondje heeft geen toegang meer tot je Polar-account* | Toestemming ingetrokken of verlopen | **Opnieuw koppelen** bij Instellingen |
| *Polar vraagt ons even te wachten* | Te veel verzoeken | Niets, Rondje probeert het opnieuw |
| *Polar gaf een serverfout* | Storing bij Polar | Niets, afwachten |
| *Het koppelen duurde te lang of was al afgerond* | Je had 15 minuten, en elke poging werkt één keer | Klik opnieuw op Polar koppelen |
| *Dit Polar-account is al gekoppeld aan een ander Rondje-account* | Een Polar-account hoort bij één Rondje-account | Ontkoppel het eerst bij het andere account |

## Ontkoppelen

Klik bij Instellingen op **Koppeling verwijderen**. Rondje zegt de toegang ook bij Polar op en wist het
toegangsbewijs. Je al opgehaalde activiteiten blijven staan.

## Voor ontwikkelaars

Zie [ADR 0025](../adr/0025-polar-via-accesslink.md) voor de keuzes.

### Polar aanzetten (eenmalig)

1. Maak op [admin.polaraccesslink.com](https://admin.polaraccesslink.com) een client aan met een Polar Flow-account.
   Terugkeeradres: `https://rondje.webfabrik.nl/koppelen/polar`.
2. Zet in Supabase bij Edge Functions → Secrets `POLAR_CLIENT_ID` en `POLAR_CLIENT_SECRET`. Een ander domein? Zet ook
   `POLAR_REDIRECT_URI`, exact gelijk aan het adres bij Polar.
3. `update providers set enabled = true where id = 'polar';` Daarna staat de knop bij Instellingen.

### Hoe het werkt

- `supabase/functions/polar-sync/index.ts`: `mode` is `start`, `finish`, `disconnect` of `manual` (met de
  gebruikers-JWT), of een cron-run met `x-cron-secret`. Logica en foutsoorten in `_shared/polar.ts`.
- `start` bewaart een eenmalige `state` in `oauth_states`; `/koppelen/polar` geeft code en state door aan `finish`.
  Die wisselt de code in, registreert de gebruiker (`POST /v3/users`) en bewaart het token (`save_oauth_connection`).
- Cron `polar-sync`: minuut 4, 19, 34, 49. `GET /v3/exercises` geeft steeds alles van de laatste 30 dagen, dus er is
  geen cursor. Per nieuwe training `GET /v3/exercises/{id}/fit`, maximaal 15 per run.
- Een gebruiker die via Beheer verwijderd wordt, wordt niet bij Polar opgezegd.
- Tests: `tests/polar-connector.test.ts` en `e2e/polar.spec.ts`.
