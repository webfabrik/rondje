# 0025. Polar via AccessLink v3 met OAuth2, elke 15 minuten ophalen

- Status: Geaccepteerd
- Datum: 2026-12-22

## Context

Na Garmin is Polar de eerste nieuwe bron ([connectors.md](../connectors.md)): gratis, zelf aan te vragen en zonder
bedrijfscontract. Anders dan bij Garmin (persoonlijke sleutel) heeft Rondje bij Polar één app met een client-id en
geheim, en geeft elke gebruiker toestemming via OAuth2.

Polar heeft twee versies van zijn API. **v3** levert het originele .FIT-bestand, maar alleen van trainingen van ná het
koppelen en van de laatste 30 dagen. **v4** (Dynamic API) kan per periode opvragen, maar geeft volgens derden geen .FIT:
tijdreeksen komen als JSON, per dag, met tokens die na ongeveer een uur verlopen.

De documentatie op polar.com was vanuit de bouwomgeving niet bereikbaar. Adressen en veldnamen komen uit
gepubliceerde clients (`polar-flow-api` op PyPI) en zijn nog niet met een echt account getest.

## Besluit

- **AccessLink v3**, zodat we `parseFit` en de opslag van Garmin hergebruiken.
- Eén Edge Function `polar-sync` voor koppelen, ontkoppelen en ophalen. Client-id en -geheim staan alleen daar
  ([ADR 0008](0008-service-role-alleen-in-edge-functions.md)); tokens in Vault.
- Polar stuurt terug naar **`/koppelen/polar` op de site**, niet rechtstreeks naar de Edge Function. De site kent de
  ingelogde gebruiker, en de eenmalige `state` moet van diezelfde gebruiker zijn. Zo kan niemand een ander zijn
  Polar-account aan het verkeerde Rondje-account laten hangen.
- **Ophalen elke 15 minuten** in plaats van webhooks. Dat zijn 96 verzoeken per gebruiker per dag; Polars limiet
  groeit volgens derden met 100 per gebruiker per dag, dus dit blijft passen als er meer gebruikers komen.
- Staat er al een activiteit uit een andere bron die binnen 10 minuten van dezelfde starttijd begon, dan slaan we de
  Polar-training over.
- `providers.enabled` bepaalt of Instellingen een bron aanbiedt. Polar staat uit tot de API-sleutels zijn ingesteld.

## Gevolgen

- Geen geschiedenis: alles van vóór het koppelen blijft bij Polar.
- Verandert het domein van Rondje, dan moeten het terugkeeradres bij Polar en `POLAR_REDIRECT_URI` mee veranderen.
- Ontdubbelen werkt één kant op: komt de Polar-training eerst binnen en Garmin daarna, dan staan ze er allebei.
- Volgende OAuth-bronnen (Wahoo, Suunto) kunnen `oauth_states` en `save_oauth_connection` hergebruiken.

## Overwogen alternatieven

- **v4**: oudere trainingen, maar een eigen parser voor de JSON, tokens verversen en één verzoek per dag aan data.
  Opnieuw bekijken als gebruikers hun geschiedenis missen.
- **Webhooks**: sneller, maar een openbaar eindpunt met handtekeningcontrole en registratie, en nog steeds een
  vangnet nodig voor gemiste meldingen. Kan later bovenop deze opzet.
