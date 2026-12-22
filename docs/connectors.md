# Connectors: welke trackers we nog willen ondersteunen

Todo-lijst voor nieuwe bronnen naast Garmin. Nagezocht op 20 december 2026; API-voorwaarden veranderen
vaak, dus check de bron opnieuw voordat je aan een connector begint.

**Uitgangspunt.** We koppelen direct aan de tracker of de app van de fabrikant, niet aan doorgeefluiken
zoals Strava (de Strava-import van de Apple Watch-periode was eenmalig). Een connector is een Edge Function
in `supabase/functions/` die activiteiten (liefst als .FIT) ophaalt en in ons eigen formaat opslaat, net als
`garmin-sync` ([ADR 0005](adr/0005-garmin-personal-api.md)).

**Twee lijsten.** "Nederland" = wat Nederlandse hardlopers en wielrenners het meest dragen of gebruiken
(Garmin niet meegeteld, die hebben we al). "Europa" = Europese merken en diensten. Er zijn geen recente
Nederlandse marktcijfers per merk gevonden; de volgorde is een inschatting op basis van wereldwijde cijfers
(Apple, Samsung en Garmin leiden) en wat in de fietswereld gangbaar is.

## Snel overzicht

| # | Dienst | Hoe koppelen | Toegang | Kosten | Moeite |
| --- | --- | --- | --- | --- | --- |
| NL1 | Apple Watch / Apple Health | Alleen op de iPhone (HealthKit), geen server-API | Eigen iOS-app | $99/jaar Apple Developer | Groot |
| NL2 | Samsung Galaxy Watch / Samsung Health | Alleen op de telefoon (Health Connect of Samsung Health Data SDK) | Eigen Android-app; Samsung-partnerprogramma | $25 eenmalig Google Play | Groot |
| NL3 | Wahoo (ELEMNT, KICKR) | Cloud-API, OAuth2, webhooks, .FIT | Aanvragen, goedkeuring sandbox → productie | Geen bekende kosten | Middel |
| NL4 | Fitbit / Google Pixel Watch | Google Health API (vervangt Fitbit Web API) | Google Cloud-project, "restricted" scopes | Gratis; beveiligingsreview kan geld kosten | Middel tot groot |
| NL5 | Zwift (binnenfietsen) | Geen openbare API | Alleen geselecteerde partners | n.v.t. | Niet mogelijk |
| EU1 | Polar (FI) | AccessLink v3, OAuth2, webhooks, .FIT | Self-service met Polar Flow-account | Gratis | Klein |
| EU2 | Suunto (FI) | Cloud-API, OAuth2, webhook met workout-id, .FIT | Partnerprogramma, alleen bedrijven | Gratis | Middel |
| EU3 | Withings (FR) | Public API, OAuth2, notificaties | Self-service in het ontwikkelaarsportaal | Gratis basisplan | Klein, maar weinig sportdata |
| EU4 | Komoot (DE) | Partner-API, OAuth2, tochten als GPX | Partnercontract | Onbekend | Middel, na contract |
| EU5 | COROS (en Decathlon Kiprun) | Partner-API, OAuth2, webhooks, .FIT; ook een MCP-server voor één gebruiker | Bedrijf met gebruikersbasis | Gratis | Middel |

**Voorstel volgorde:** Polar → Wahoo → Suunto/COROS (aanvragen als Webfabrik) → Fitbit → Apple/Samsung
pas als er een eigen mobiele app komt.

## Nederland

### NL1. Apple Watch / Apple Health

- [ ] Beslissen of er een iOS-app komt (raakt [ADR 0005](adr/0005-garmin-personal-api.md) en
  [ADR 0012](adr/0012-native-app-later-met-expo.md): nu bewust geen Apple Health)
- **Hoe:** Apple heeft geen web-API. Een app op de iPhone leest workouts en routes uit HealthKit
  (`HKWorkoutRoute`, via een anchored query omdat de route later kan veranderen) en stuurt ze naar Supabase.
  Bestaande apps doen precies dit ("sync naar je eigen server").
- **Nodig:** Expo-app met een HealthKit-module, iPhone, Mac/EAS voor de build.
- **Kosten:** Apple Developer Program $99 per jaar (nodig voor TestFlight/App Store; zonder betaald
  account alleen op je eigen toestel testen). iOS bepaalt wanneer achtergrondsync draait.
- **Bronnen:** [Apple: reading route data](https://developer.apple.com/documentation/healthkit/reading-route-data),
  [Apple: memberships](https://developer.apple.com/support/compare-memberships)

### NL2. Samsung Galaxy Watch / Samsung Health

- [ ] Samen oppakken met de Android-app (Maarten heeft Android)
- **Hoe:** Geen web-API. Op de telefoon via Health Connect (Samsung Health schrijft daarin) of de
  Samsung Health Data SDK. GPS-routes in Health Connect hebben een aparte toestemming die de gebruiker
  in een eigen dialoog moet geven, en lezen op de achtergrond vraagt nog een extra toestemming.
- **Nodig:** Expo-app met Health Connect-module. Voor de Samsung-SDK een partneraanvraag (bij lezen zonder
  goedkeuring werkt het alleen in ontwikkelaarsmodus; Samsung nam aanvragen een tijd niet aan).
- **Kosten:** Google Play-ontwikkelaarsaccount $25 eenmalig.
- **Let op:** dit gaat in tegen het besluit "geen Health Connect" (ADR 0005). Opnieuw beslissen als de app er komt.
- **Bronnen:** [Android: exercise routes](https://developer.android.com/health-and-fitness/health-connect/features/exercise-routes),
  [Samsung Health Data SDK](https://developer.samsung.com/health/data)

### NL3. Wahoo

- [ ] App aanmaken bij Wahoo en Wahoo aanzetten (stappen in [help/wahoo.md](help/wahoo.md#wahoo-aanzetten-eenmalig))
- [x] Connector `wahoo-sync`: OAuth2, webhook `workout_summary`, geschiedenis, .FIT ([ADR 0026](adr/0026-wahoo-via-cloud-api.md))
- [ ] Met een echt Wahoo-account controleren: webhook, starttijd en .FIT
- [ ] Van sandbox naar productie laten zetten zodra er meer dan een paar gebruikers zijn
- **Waarom:** veel gebruikt bij wielrenners (ELEMNT-fietscomputers, KICKR-trainers), dus relevant voor het clubje.
- **Hoe:** Wahoo Cloud API (`api.wahooligan.com`), OAuth2. Access token 2 uur, refresh-token werkt één keer, hooguit
  10 openstaande access tokens per gebruiker. Webhook met scope `offline_data`; mislukte meldingen probeert Wahoo
  opnieuw na 30 min, 4 uur, 24 uur en 72 uur (volgens derden).
- **Beperking:** ritten die Wahoo zelf van een andere app kreeg, geeft de API niet door.
- **Limieten per app:** sandbox 25 per 5 min, 100 per uur, 250 per dag; productie 200, 1.000 en 5.000 (volgens derden).
  Bestanden downloaden en tokens vernieuwen tellen niet mee.
- **Voorwaarden:** trekt een gebruiker de toestemming in, dan moeten zijn gegevens weg, tenzij je met de gebruiker anders
  afspreekt. Wahoo mag eisen dat opgeslagen gegevens binnen 48 uur verdwijnen.
- **Kosten:** geen bekend.
- **Bronnen:** [Wahoo Cloud API](https://cloud-api.wahooligan.com), [ontwikkelaarsportaal](https://developers.wahooligan.com),
  [API-voorwaarden](https://www.wahoofitness.com/wahoo-api-agreement)

### NL4. Fitbit / Google Pixel Watch

- [ ] Google Cloud-project aanmaken en de Google Health API proberen met Maartens eigen account
- **Hoe:** de oude Fitbit Web API is in het najaar van 2026 uitgezet (einde support 30 september 2026).
  Opvolger is de Google Health API met Google OAuth; gebruikers moeten opnieuw toestemming geven.
- **Nodig:** Google Cloud-project. Alle scopes zijn "restricted", dus voor een openbare app een privacy-
  en beveiligingsreview. Voor een klein clubje kan een app in testmodus met een beperkte lijst testgebruikers
  volstaan (nog nagaan of dat hier mag en hoe lang tokens dan geldig blijven).
- **Kosten:** API gratis; een verplichte beveiligingsbeoordeling kan geld kosten als we ooit openbaar gaan.
- **Bronnen:** [Google Health API](https://developers.google.com/health/about),
  [migratiegids](https://developers.google.com/health/migration)

### NL5. Zwift

- [ ] Niets bouwen; Zwift-ritten komen binnen via Garmin Connect (Zwift exporteert daarheen)
- **Hoe:** geen openbare API, alleen geselecteerde partners (TrainingPeaks, intervals.icu e.d.).
  Community-tools gebruiken onofficiële endpoints; dat doen we niet.
- **Kosten:** n.v.t.
- **Bron:** [Zwift-forum: API voor derden](https://forums.zwift.com/t/api-for-3rd-party-app-sync-zwift-activities/655226)

## Europa

### EU1. Polar (Finland), eerste kandidaat

- [ ] API-client aanmaken in het Polar-adminportaal en Polar aanzetten (stappen in [help/polar.md](help/polar.md#polar-aanzetten-eenmalig))
- [x] Connector `polar-sync`: OAuth2 → gebruiker registreren → elke 15 minuten ophalen → .FIT ([ADR 0025](adr/0025-polar-via-accesslink.md))
- [ ] Met een echt Polar-account controleren: starttijd, cadans en .FIT
- [ ] Later: AccessLink v4 bekijken voor oudere trainingen (v4 kan volgens derden per periode opvragen)
- **Hoe:** AccessLink v3, OAuth2. Webhook met type `EXERCISE` en een geheim om de payload te controleren.
  Gebruik de niet-transactionele endpoints (`GET /v3/exercises`, `/v3/exercises/{id}/fit`); de oude
  transactie-endpoints zijn sinds augustus 2025 verouderd.
- **Beperking:** alleen trainingen van ná het koppelen, en alleen van de laatste 30 dagen. Geen
  geschiedenis ophalen zoals bij de Garmin-backfill; daarvoor moet de gebruiker een export uit Polar Flow uploaden.
- **Nodig:** een gewoon Polar Flow-account; geen goedkeuring of bedrijf.
- **Kosten:** gratis.
- **Bronnen:** [Polar AccessLink](https://www.polar.com/accesslink-api/),
  [officieel voorbeeld](https://github.com/polarofficial/accesslink-example-python)

### EU2. Suunto (Finland)

- [ ] Partneraanvraag indienen namens Webfabrik (Suunto geeft geen toegang voor persoonlijk gebruik)
- **Hoe:** Suunto Cloud API via APIZone, OAuth2. Webhook (POST met `username` en `workoutid`), daarna
  de .FIT ophalen. Ook uploaden van workouts naar Suunto kan.
- **Nodig:** bedrijf of organisatie, API-overeenkomst tekenen. Aanvragen worden wekelijks beoordeeld,
  maximaal twee weken wachten.
- **Kosten:** gratis.
- **Bronnen:** [Suunto APIZone FAQ](https://apizone.suunto.com/faq), [APIZone](https://apizone.suunto.com/)

### EU3. Withings (Frankrijk)

- [ ] Lage prioriteit: vooral gewicht, slaap en hartslag; sporthorloges (ScanWatch) gebruiken de GPS van de telefoon
- **Hoe:** Public API (`wbsapi.withings.net`), OAuth2, scope `user.activity` voor workouts. Notificaties per
  gebruiker naar een openbare HTTPS-URL. Limiet 120 verzoeken per minuut.
- **Nodig:** app aanmaken in het Withings-ontwikkelaarsportaal; geen contract.
- **Kosten:** gratis basisplan; Enterprise voor hogere limieten.
- **Bronnen:** [Withings app-to-app](https://developer.withings.com/developer-guide/v3/withings-solutions/app-to-app-solution/),
  [notificaties](https://developer.withings.com/developer-guide/v3/data-api/keep-user-data-up-to-date)

### EU4. Komoot (Duitsland)

- [ ] Mail naar partner@komoot.de: interesse in partnercontract voor routes importeren/exporteren
- **Waarom:** populair in Nederland en Europa voor routes plannen; vooral interessant voor onze routebouwer
  (geplande tochten importeren, onze routes naar Komoot sturen), minder voor activiteiten.
- **Hoe:** API v007, OAuth2 met scopes `profile` (tochten lezen, als GPX) en `tour-upload`.
- **Nodig:** partnercontract; zonder contract is gebruik verboden. Onofficiële bibliotheken die met
  Komoot-wachtwoorden werken gebruiken we niet.
- **Kosten:** onbekend.
- **Bron:** [Komoot API v007](https://static.komoot.de/doc/external-api/v007/index.html)

### EU5. COROS (en Decathlon Kiprun)

- [ ] Uitzoeken of de COROS MCP-server (één gebruiker) bruikbaar is als "persoonlijke sleutel", zoals bij Garmin
- [ ] Anders partneraanvraag via api@coros.com
- **Waarom:** COROS is geen Europees merk, maar Decathlons Kiprun-horloges draaien op COROS en de COROS-app,
  dus één connector dekt beide. COROS en Wahoo wisselen sinds april 2026 onderling data uit.
- **Hoe:** Partner-API met OAuth2, webhooks, .FIT-download, GPX-routes heen en terug, 1.000 calls per minuut.
- **Nodig:** geregistreerd bedrijf met een aantoonbare gebruikersbasis; dat haalt Rondje nu waarschijnlijk niet.
- **Kosten:** gratis.
- **Bronnen:** [COROS: API-aanvraag](https://support.coros.com/hc/en-us/articles/17085887816340-Submit-an-API-Application),
  [COROS × Wahoo](https://coros.com/stories/press-release/c/coros-wahoo-partnership)

## Afgevallen of later

- **Hammerhead Karoo (SRAM):** geen openbare API, alleen partners. Karoo uploadt naar Strava; later bekijken.
- **Huawei, Amazfit/Zepp:** Huawei Health Kit vraagt een aanvraag per scope; Zepp heeft geen openbare
  documentatie. Pas bekijken als iemand in de club zo'n horloge heeft.
- **Aggregators (Terra, Thryve):** één API voor alle merken, maar betaald en weer een tussenpartij.
  Open Wearables is een open-source alternatief om te bekijken als we veel bronnen willen.

## Voor elke nieuwe connector

- [ ] ADR schrijven (nieuwe provider) en een rij in `providers`
- [ ] Sleutels en tokens in Vault, nooit in de repo ([ADR 0009](adr/0009-geen-geheimen-in-de-repo.md))
- [ ] Ontdubbelen met bestaande activiteiten (zelfde starttijd binnen ~10 min, zoals bij de Strava-import)
- [ ] Help-pagina in `docs/help/` en de nep-Supabase uitbreiden voor e2e
