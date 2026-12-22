---
title: Wahoo koppelen en synchroniseren
description: Zo koppel je je ELEMNT of KICKR, wat er meekomt, en wat je doet bij een foutmelding.
order: 12
---

# Wahoo koppelen en synchroniseren

Rondje haalt je ritten op uit je Wahoo-account. Je logt in bij Wahoo en geeft toestemming; een sleutel is niet nodig.

## Koppelen

1. Ga naar [Instellingen → Koppelingen](/instellingen#koppelingen) en klik op **Wahoo koppelen**. Zie je die knop niet,
   dan staat Wahoo nog niet aan in Rondje.
2. Log in bij Wahoo en geef toestemming. Laat alle vinkjes aan staan.
3. Je komt vanzelf terug in Rondje.

## Wat komt er binnen?

- **Je eerdere ritten.** Rondje haalt er ongeveer 40 per uur op, de nieuwste eerst.
- **Nieuwe ritten.** Zodra je fietscomputer met Wahoo heeft gesynchroniseerd, krijgt Rondje een seintje. Mist er een, dan
  vindt Rondje hem bij de controle elke 6 uur, of meteen als je op **Nu ophalen** klikt.
- Route, hoogte, snelheid, hartslag, cadans en vermogen komen mee als je sensoren ze hebben gemeten.
- **Ritten uit andere apps niet.** Wat Wahoo zelf van een andere app kreeg, geeft Wahoo niet door.
- Staat dezelfde activiteit al in Rondje vanuit een andere bron (begonnen binnen 10 minuten), dan slaat Rondje de
  Wahoo-versie over. Komt de andere bron later binnen, dan zie je ze allebei; verwijder er dan één.

## Foutmeldingen en wat je doet

| Melding | Wat er aan de hand is | Wat jij doet |
| --- | --- | --- |
| *Rondje heeft geen toegang meer tot je Wahoo-account* | Toestemming ingetrokken of verlopen | **Opnieuw koppelen** bij Instellingen |
| *Wahoo vraagt ons even te wachten* | Te veel verzoeken | Niets, Rondje probeert het opnieuw |
| *Wahoo gaf een serverfout* | Storing bij Wahoo | Niets, afwachten |
| *Het koppelen duurde te lang of was al afgerond* | Je had 15 minuten, en elke poging werkt één keer | Klik opnieuw op Wahoo koppelen |
| *Dit Wahoo-account is al gekoppeld aan een ander Rondje-account* | Een Wahoo-account hoort bij één Rondje-account | Ontkoppel het eerst bij het andere account |

## Ontkoppelen

Klik bij Instellingen op **Koppeling verwijderen** en kies wat er met je Wahoo-ritten gebeurt:

- **Bewaren in Rondje**: de ritten blijven staan, er komen geen nieuwe bij.
- **Ook wissen**: alle ritten die uit Wahoo kwamen verdwijnen, met hun bestanden en deellinks. Dit kun je niet ongedaan
  maken.

In beide gevallen zegt Rondje de toegang ook bij Wahoo op.

## Voor ontwikkelaars

Zie [ADR 0026](../adr/0026-wahoo-via-cloud-api.md) voor de keuzes.

### Wahoo aanzetten (eenmalig)

1. Maak op [developers.wahooligan.com](https://developers.wahooligan.com) een app aan. Hij begint in de sandbox.
   - Terugkeeradres: `https://rondje.webfabrik.nl/koppelen/wahoo`
   - Scopes: `user_read`, `workouts_read`, `offline_data`
   - Webhook: `https://snqpcvavqmjlayvgomkq.supabase.co/functions/v1/wahoo-sync/webhook`, met een webhook-token
2. Zet in Supabase bij Edge Functions → Secrets `WAHOO_CLIENT_ID`, `WAHOO_CLIENT_SECRET` en `WAHOO_WEBHOOK_TOKEN`. Een
   ander domein? Zet ook `WAHOO_REDIRECT_URI`, exact gelijk aan het adres bij Wahoo.
3. `update providers set enabled = true where id = 'wahoo';` Daarna staat de knop bij Instellingen.

### Hoe het werkt

- `supabase/functions/wahoo-sync/index.ts`: `…/webhook` voor Wahoo, `mode` is `start`, `finish`, `disconnect` of `manual`
  (met de gebruikers-JWT), of een cron-run met `x-cron-secret`. Logica en foutsoorten in `_shared/wahoo.ts`.
- Vault: `secret_id` = refresh-token, `token_secret_id` = access-token. Een refresh-token werkt één keer; vernieuw dus
  alleen via `wahooAccessToken`, dat het slot en de volgorde regelt.
- `connections.sync_cursor`: `page` tijdens de geschiedenis, daarna `historyDone`. `pending` = volgende run meteen verder.
- Wahoo's getallen zijn tekst (`"24909.71"`). `workout_summary` is leeg bij geplande of nog niet verwerkte ritten.
- Is er nog geen .FIT, dan wachten we tot de rit 24 uur oud is; daarna slaan we alleen de samenvatting op.
- De limiet geldt voor alle gebruikers samen. Controleer bij `rate_limit`-fouten of de app nog in de sandbox staat.
- Een gebruiker die via Beheer verwijderd wordt, wordt niet bij Wahoo opgezegd.
- Tests: `tests/wahoo-connector.test.ts` en `e2e/wahoo.spec.ts`.
