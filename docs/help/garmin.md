---
title: Garmin koppelen en synchroniseren
description: Sleutel maken, hoe vaak er gesynchroniseerd wordt, limieten en wat je doet bij een foutmelding.
order: 10
---

# Garmin koppelen en synchroniseren

Rondje haalt je runs en ritten op uit Garmin Connect met de **Garmin Connect Personal API**. Daarvoor maak je
zelf een persoonlijke API-sleutel in Garmin Connect en plak je die in Rondje. Daarna gaat alles automatisch.

## Koppelen in drie stappen

1. Open in Garmin Connect (web) [Instellingen → Personal API](https://connect.garmin.com/app/settings/personalApiToken)
   en klik op **Create**.
2. Kies de geldigheid. Neem **1 jaar**: dat is het langst, en Garmin mailt je ongeveer een week voor het verloopt.
   (Je kunt ook 30, 90 of 180 dagen kiezen.)
3. Kopieer de sleutel (je ziet hem maar één keer) en plak hem in Rondje bij
   [Instellingen → Koppelingen](/instellingen#koppelingen).

Binnen 10 minuten komen je activiteiten van de **laatste 90 dagen** binnen. Wil je niet wachten, tik dan op het
**ophaal-icoon** (twee draaiende pijlen) rechtsboven, of op **Nu ophalen** bij Synchroniseren op de pagina **Jij**.
Daar zie je ook wanneer er voor het laatst is opgehaald.

> **Deel je sleutel met niemand**, ook niet in een chat of e-mail. Met de sleutel kan iemand al je Garmin-data
> lezen. Heb je hem toch ergens geplakt? Verwijder hem in Garmin Connect, maak een nieuwe en plak die in Rondje.

## Hoe vaak wordt er gesynchroniseerd?

- **Automatisch elke 10 minuten** (om 7, 17, 27 … minuten over het uur). Je hoeft er niets voor te doen.
  Een nieuwe rit staat dus meestal binnen 10 minuten nadat hij in Garmin Connect verschijnt in Rondje.
  (Garmin Connect krijgt hem zelf pas als je horloge of fietscomputer heeft gesynchroniseerd via de app.)
- Per keer worden **maximaal 15 nieuwe activiteiten** gedownload. Heb je er meer (bijvoorbeeld bij de eerste
  keer), dan komt de rest in de volgende uren vanzelf binnen.
- Activiteiten die al binnen zijn worden overgeslagen. Je krijgt dus nooit dubbele.
- Rondje kijkt steeds een dag terug vanaf je laatst opgehaalde activiteit, zodat een activiteit die Garmin
  wat later verwerkt ook nog meekomt.

## Oudere activiteiten: volledige geschiedenis importeren

De gewone sync haalt de eerste keer de **laatste 90 dagen** op en daarna alleen wat **nieuwer** is. Daarom
helpt "Nu ophalen" niet voor oudere activiteiten. Daarvoor is er een aparte knop:

1. Ga naar [Instellingen → Koppelingen](/instellingen#koppelingen) en klik bij *Volledige geschiedenis* op
   **Volledige geschiedenis importeren**. (Een beheerder kan dit ook voor jou starten bij Beheer.)
2. Rondje haalt meteen de eerste 15 oudere activiteiten op, en daarna **elke 10 minuten 15 meer**, steeds verder
   terug in de tijd. Je hoeft de pagina niet open te houden.
3. Bij Instellingen zie je hoeveel er al binnen zijn en tot welke maand Rondje is. Als alles binnen is,
   staat er *Klaar*.

Hoe lang duurt het? Ongeveer **90 activiteiten per uur**: 500 activiteiten is zo'n 6 uur, 1.000 zo'n 11 uur.
Het tempo is bewust rustig, zodat Garmin ons niet blokkeert. Vraagt Garmin toch om te wachten, dan pauzeert
de import een uur en gaat daarna vanzelf verder.

Goed om te weten:

- Van oude activiteiten bewaren we de route, hartslag, snelheid en de rest, maar **niet het originele
  .FIT-bestand** (dat staat nog steeds bij Garmin). Zo blijft de opslag binnen het gratis plan.
  Daarom heeft een oude activiteit geen downloadknop voor het .FIT-bestand.
- Je kunt de import later nog een keer starten ("Opnieuw controleren"); wat al binnen is wordt overgeslagen.
- Beste prestaties, records en inzichten worden voor elke geïmporteerde activiteit meteen bijgewerkt.

## Activiteiten die alleen in Strava staan

Heb je een tijd met een ander horloge gesport (bijvoorbeeld een Apple Watch), dan staan die activiteiten niet
bij Garmin. Zulke activiteiten kunnen eenmalig uit Strava worden overgezet. Ze krijgen in Rondje de bron
**Strava** (zie het label bovenaan de activiteit) en tellen gewoon mee in records en inzichten.

- Er wordt alleen overgezet wat **niet al via Garmin binnenkomt**, zodat er geen dubbele activiteiten ontstaan.
- Korte of binnenactiviteiten zonder GPS komen binnen als samenvatting (afstand, tijd, hartslag), zonder grafieken.
- Er is (nog) geen vaste Strava-koppeling: nieuwe activiteiten komen via Garmin binnen.

## Wanneer druk je op Nu ophalen?

Het ophaal-icoon staat rechtsboven (op de computer naast het logo); dezelfde knop staat bij **Jij → Synchroniseren**.

Alleen als je niet tot de volgende automatische sync (hooguit 10 minuten) wilt wachten:

- je bent net terug van een rit en wilt hem meteen zien (wacht tot hij in Garmin Connect staat);
- je hebt net een nieuwe sleutel geplakt en wilt zien of hij werkt;
- er stond een foutmelding en je wilt controleren of het weer werkt.

Rammen heeft geen zin: als Garmin de activiteit nog niet heeft, haalt Rondje hem ook niet op. En te veel
verzoeken achter elkaar kan ertoe leiden dat Garmin je even blokkeert (zie Limieten).

## Limieten

| Wat | Limiet | Gevolg |
| --- | --- | --- |
| Geldigheid sleutel | 30, 90, 180 dagen of 1 jaar (jij kiest) | Daarna werkt de sync niet meer tot je een nieuwe sleutel plakt |
| Wiens data | Alleen je eigen Garmin-account | Elk clublid koppelt zijn eigen sleutel |
| Hoe de data binnenkomt | Rondje moet zelf vragen (geen meldingen van Garmin) | Daarom de sync elke 10 minuten |
| Toegangstoken | 24 uur geldig (of korter als de sleutel eerder verloopt); geen refresh-tokens | Rondje vraagt ongeveer eens per 23 uur een nieuw token aan |
| Aantal verzoeken | Garmin noemt geen vaste limiet, maar mag die altijd instellen of wijzigen | Bij te veel verzoeken kan Garmin vertragen, weigeren (429) of je toegang tijdelijk blokkeren, zonder waarschuwing |
| Activiteiten per sync | 15 (eigen keuze in Rondje) | Rest volgt bij de volgende syncs |
| Eerste keer | 90 dagen terug (eigen keuze in Rondje) | Oudere activiteiten via *Volledige geschiedenis importeren* |
| Volledige geschiedenis | 15 activiteiten per 10 minuten (eigen keuze in Rondje) | Ongeveer 90 per uur; oude .FIT-bestanden worden niet bewaard |

Wat Rondje elke 10 minuten bij Garmin doet: één keer de lijst met recente activiteiten opvragen, en per nieuwe
activiteit het .FIT-bestand downloaden. Je sleutel zelf werkt niet rechtstreeks: Rondje wisselt hem in voor een
toegangstoken dat 24 uur geldig is, bewaart dat versleuteld, en vraagt pas een nieuw aan als het binnen een uur
verloopt. Dat is ruim binnen wat Garmin voor persoonlijk gebruik verwacht.

**Gebruiksvoorwaarden in het kort** (Garmin Connect Personal API Supplemental Terms): de sleutel is persoonlijk,
alleen voor tools die je voor jezelf maakt of draait, en je mag hem met niemand delen. Garmin mag limieten
instellen en bij overtreding je toegang stoppen en de sleutel intrekken.

## Foutmeldingen en wat je doet

Gaat er iets mis, dan zie je bovenaan Activiteiten een rode melding. Wat die betekent:

| Melding | Wat er aan de hand is | Wat Rondje doet | Wat jij doet |
| --- | --- | --- | --- |
| *Garmin accepteert je API-sleutel niet meer* | Sleutel verlopen of verwijderd in Garmin Connect | Stopt met automatisch proberen | Nieuwe sleutel maken en plakken bij Instellingen → Koppelingen |
| *Garmin gaf een serverfout bij het aanmelden met je sleutel* | Storing bij Garmin (zie hieronder wat er op 16 december speelde) | Probeert het automatisch opnieuw | Een paar uur afwachten. Blijft het? Meld het, dan zoeken we het uit |
| *Garmin gaf een serverfout bij het ophalen van activiteiten* | Storing bij Garmin | Probeert het automatisch opnieuw | Niets, afwachten |
| *Garmin vraagt ons even te wachten* | Te veel verzoeken achter elkaar | Probeert het bij de volgende sync opnieuw | Niet op Nu ophalen drukken, afwachten |
| *Er ging iets mis bij het verwerken* | Fout in Rondje zelf, bv. een bestand dat niet gelezen kon worden | Probeert het automatisch opnieuw | Blijft het staan? Meld het, met datum en tijd |

Zodra een sync weer lukt, verdwijnt de melding vanzelf. Een nieuwe sleutel plakken wist de melding ook.

**Wat er op 16 december gebeurde:** vanaf 17:07 (Nederlandse tijd) gaf Garmin een serverfout (500) bij het
aanmelden, ook met een gloednieuwe sleutel. Uitgezocht: dezelfde sleutel werkte wél vanaf een server in de VS,
maar gaf een 500 vanaf Supabase in Frankfurt en Londen. Een ongeldige sleutel gaf vanaf al die plekken netjes
een 401. Het probleem zat dus bij Garmins Europese kant, niet bij de sleutel. Sindsdien draait de sync in de
Supabase-regio us-east-1 (zie *Voor ontwikkelaars*). Gaat het in Europa weer goed, dan kan dat terug.

## Waar je op moet letten

- **Zet een herinnering** voor de vervaldatum van je sleutel. Garmin mailt een week van tevoren; maak dan
  meteen een nieuwe en plak die in Rondje.
- **Verwijder je een sleutel in Garmin Connect**, plak dan direct een nieuwe in Rondje, anders stopt de sync.
- **Een sleutel per persoon.** De Personal API is bedoeld voor je eigen data. Een clublid gebruikt zijn eigen
  Garmin-account en eigen sleutel, nooit die van een ander.
- **Wat wordt opgeslagen:** de samenvatting en tijdreeksen (GPS, hoogte, hartslag, snelheid, cadans, vermogen,
  temperatuur) en het originele .FIT-bestand. Je sleutel staat versleuteld opgeslagen en is na het plakken
  niet meer zichtbaar, ook niet voor de beheerder.
- **Activiteit zonder bestand bij Garmin** (bijvoorbeeld handmatig ingevoerd): Rondje neemt dan alleen de
  samenvatting over (afstand, tijd, hartslag, …), zonder kaart en grafieken.
- **Koppeling verwijderen** wist de sleutel en het toegangsbewijs, maar niet je al opgehaalde activiteiten.

## Voor ontwikkelaars

**Stroom**

1. `pg_cron`-taak `garmin-sync` (elke 10 minuten, minuut 7, 17, …; migratie `*_garmin_sync_elke_10_min.sql`) roept via `pg_net` de Edge Function `garmin-sync` aan met
   header `x-cron-secret` (Vault-geheim `cron_secret`). Die neemt alle koppelingen met `status = 'active'`.
2. **Nu ophalen** roept dezelfde functie aan met de gebruikers-JWT (`syncGarminNow` in `src/lib/api.ts`);
   dan alleen de eigen koppeling, ook als `status = 'error'`.
3. Beide aanroepen sturen `x-region: us-east-1` (cron-migratie `*_garmin_sync_us_region.sql`,
   `FunctionRegion.UsEast1` in `syncGarminNow`), zodat de functie in de VS draait. Reden: op 16 dec 2026 gaf
   Garmins token-endpoint vanaf eu-central-1 en eu-west-2 een lege 500 voor geldige sleutels, vanaf us-east-1
   een token. De data wordt nog steeds in Frankfurt opgeslagen. Wil je terug naar Europa: test eerst met een
   echte sleutel vanaf een EU-regio, en haal dan de header op beide plekken weg.
4. De functie haalt de sleutel uit Vault (`get_connection_secret`) en het bewaarde bearer-token
   (`get_connection_token`). Is het token er niet of verloopt het binnen een uur, dan wisselt hij de sleutel in:
   `POST https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token`
   met `Authorization: ApiKey <sleutel>`. Het antwoord is een JWT, volgens Garmin 24 uur geldig (of tot de sleutel
   verloopt); de `exp`-claim is leidend. Refresh-tokens bestaan niet: gewoon opnieuw de sleutel inwisselen.
   Nieuw token gaat terug in Vault (`save_connection_token`).
5. Activiteitenlijst: `GET /activitylist-service/activities/search/activities` (pagina's van 50, vanaf
   `sync_cursor.lastStart` min een dag, eerste keer 90 dagen). Per nieuwe activiteit:
   `GET /download-service/files/activity/{id}` (ZIP met .FIT), parsen met `_shared/fit.ts`, opslaan met
   `_shared/store.ts` (tabellen `activities` en `activity_streams`, bestand in bucket `activity-files`).
6. Elke run komt in `sync_runs`. De koppeling krijgt `last_synced_at`, `sync_cursor`, en bij fouten
   `last_error` (de tekst voor de gebruiker), `error_kind` en `error_count` (fouten op rij).

**Volledige geschiedenis (backfill)**, zie [ADR 0016](../adr/0016-volledige-geschiedenis-zonder-fit.md)

- Starten: RPC `request_garmin_backfill(p_user)` (eigen koppeling, of een ander als admin). Zet
  `backfill_status = 'running'`, `backfill_before` = oudste activiteit (of nu), `backfill_count = 0`.
- Cron `garmin-backfill` (minuut 2, 12, 22, …) roept `garmin-sync` aan met `{"mode":"backfill"}`. De functie
  neemt koppelingen met `backfill_status = 'running'` en `backfill_next_at <= now()`. De knop in de app roept
  dezelfde modus aan met de gebruikers-JWT (eerste batch meteen, eigen koppeling).
- `garminBackfill` in `_shared/garmin.ts`: lijst met `endDate = backfill_before` (dag, inclusief), nieuwste
  eerst, bekende overslaan, hooguit 15 downloaden en 10 lijstpagina's per batch. Nieuwe `backfill_before` =
  oudste bekeken activiteit. Laatste (onvolle) pagina helemaal verwerkt = `done`.
- Pauzes: 9 min na een batch, 60 na een 429, 30 na een andere fout; een 401/403 zet `backfill_status = 'paused'`.
- Backfill-activiteiten krijgen geen `raw_file_path` (geen .FIT in opslag).
- **Geen .FIT bij Garmin** (handmatig ingevoerde activiteit, oude GPX/TCX-upload, 404 op de download): de
  connector bewaart dan alleen de samenvatting uit de lijst (`summaryActivity`, `extra.summaryOnly = true`), zonder
  tijdreeksen. Zo'n activiteit hield tot 20 dec 2026 de hele backfill tegen. 401/403/429/5xx stoppen de run wel.

**Foutsoorten** (`classifyStatus` in `supabase/functions/_shared/garmin.ts`)

| `error_kind` | HTTP | Gedrag |
| --- | --- | --- |
| `auth` | 401, 403 | `status = 'error'`, token gewist, cron slaat de koppeling over tot er een nieuwe sleutel is |
| `rate_limit` | 429 | Volgende run (10 min) opnieuw |
| `garmin_down` | 5xx | Token-aanvraag wordt binnen dezelfde run één keer herhaald (na 2 s); daarna volgende run |
| `other` | rest, of fout in eigen code | Volgende run opnieuw |

Weigert Garmin een *bewaard* token (401 op de lijst), dan vraagt de connector één keer een nieuw token aan
voordat hij opgeeft.

**Debuggen**

```sql
-- laatste runs, met technisch detail tussen [ ]
select started_at, status, error, activities_added from sync_runs order by started_at desc limit 20;
-- staat van de koppelingen
select user_id, status, error_kind, error_count, last_error, last_synced_at, token_expires_at from connections;
```

In de logs van de Edge Function staat per fout een regel `garmin-sync <connection-id>: <soort> <detail>` met het
begin van Garmins antwoord. Sleutels en tokens komen nooit in de logs of in `sync_runs`.

**Limieten van Supabase (Free)** voor de functie: maximaal 150 s per aanroep en 2 s CPU-tijd (wachten op
Garmin telt niet mee). Daarom maximaal 15 downloads per run (`MAX_PER_RUN`). Eén aanroep per 10 minuten is
ongeveer 4.500 per maand (plus ~4.500 voor de backfill), ver onder het maandquotum van 500.000.

**Bestanden:** `supabase/functions/garmin-sync/index.ts`, `supabase/functions/_shared/{garmin,fit,store,types}.ts`,
migraties `*_connector_secrets_and_cron.sql` en `*_garmin_token_cache.sql`, tests in `tests/garmin-connector.test.ts`.
Een nieuwe bron (Wahoo, Polar, …) implementeert de `Connector`-interface uit `_shared/types.ts`.

**Bronnen:** [Garmin Personal API FAQ](https://developer.garmin.com/gc-developer-program/personal/personal-faq/),
[Garmins eigen Python-client](https://github.com/garmin/connect-personal-api-python),
[Supabase Edge Functions-limieten](https://supabase.com/docs/guides/functions/limits).
