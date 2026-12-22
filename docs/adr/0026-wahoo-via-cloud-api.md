# 0026. Wahoo via de Cloud API: webhook voor nieuwe ritten, lijst voor de geschiedenis

- Status: Geaccepteerd
- Datum: 2026-12-22

## Context

Wahoo is de tweede bron met OAuth2, na Polar ([ADR 0025](0025-polar-via-accesslink.md)). De API verschilt op drie punten:

- **De limiet geldt voor de hele app, niet per gebruiker.** Een nieuwe app begint in de sandbox, met volgens derden
  250 verzoeken per dag. Elke 15 minuten kijken kost 96 verzoeken per gebruiker per dag: bij drie gebruikers is dat op.
- **Tokens verlopen na 2 uur** en een refresh-token werkt maar één keer.
- **De geschiedenis is wel op te vragen**, en elke rit heeft een .FIT-bestand dat zonder token te downloaden is en niet
  meetelt voor de limiet.

De documentatie op `cloud-api.wahooligan.com` was vanuit de bouwomgeving alleen via zoekresultaten te lezen. De
connector is nog niet met een echt account getest.

## Besluit

- **Nieuwe ritten komen binnen via de webhook** `workout_summary`. Daarin staat alles wat we nodig hebben, dus dat kost
  geen enkel API-verzoek.
- **De lijst `GET /v1/workouts` gebruiken we voor de geschiedenis en als vangnet.** Na het koppelen lopen we de lijst elke
  15 minuten verder af (10 ritten en hooguit 3 verzoeken per keer). Daarna kijken we nog elke 6 uur.
- **Tokens vernieuwen gebeurt achter een slot** in de database (`claim_token_refresh`). Beide nieuwe tokens worden samen
  bewaard (`save_oauth_tokens`) voordat we ze gebruiken, want pas bij gebruik trekt Wahoo de oude in.
- **Bij het ontkoppelen kiest de gebruiker** of de Wahoo-ritten in Rondje blijven of gewist worden. Wahoo's voorwaarden
  eisen wissen, tenzij de gebruiker en wij iets anders afspreken; die keuze is de afspraak.
- De webhook controleert het geheim in de inhoud, en we downloaden alleen bestanden van `*.wahooligan.com`.
- De site krijgt één set onderdelen voor alle OAuth-bronnen (`src/lib/oauth-connect.ts`, `/koppelen/[bron]`).

## Gevolgen

- Zonder ingestelde webhook werkt alles, maar kan een nieuwe rit tot 6 uur op zich laten wachten.
- Trekt iemand de toestemming in bij Wahoo zelf, dan merken we dat pas bij het volgende verzoek. De koppeling krijgt dan
  een foutmelding; de ritten blijven staan tot de gebruiker bij Instellingen kiest.
- Ontdubbelen werkt één kant op, net als bij Polar: wie het eerst binnen is, blijft staan. Komt daarna dezelfde rit van
  Garmin, dan staan ze er allebei.
- Verandert het domein, dan moeten het terugkeeradres bij Wahoo en `WAHOO_REDIRECT_URI` mee. De webhook wijst naar
  Supabase en verandert niet.

## Overwogen alternatieven

- **Alleen de lijst ophalen**, zoals bij Polar: eenvoudiger, maar in de sandbox genoeg voor hooguit twee gebruikers.
- **Alleen de webhook**: geen geschiedenis, en een gemiste melding is een gemiste rit.
