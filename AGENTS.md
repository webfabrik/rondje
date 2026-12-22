<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Rondje: context voor AI-assistenten

Rondje is een eigen sportplatform (alternatief voor Strava/Komoot) voor Maarten en een klein wielrenclubje.
Taal van de app, code-commentaar, commits en PR's: **Nederlands**. Live op https://rondje.webfabrik.nl.

## Werkafspraken

- Lees `CONTRIBUTING.md`: Vercel bouwt alleen `main`, PR's worden door GitHub Actions gecontroleerd
  (lint, tests, npm audit, build, e2e, gitleaks, CodeQL), en push gebundeld (niet na elke kleine commit).
- **Architectuurbeslissingen staan in [`docs/adr/`](docs/adr/README.md).** Lees ze voordat je een keuze omgooit
  (waar data staat, routing, auth, pipeline). Een nieuwe architectuurkeuze krijgt een nieuwe ADR in dezelfde PR.
- **Geen geheimen in de repo** ([ADR 0009](docs/adr/0009-geen-geheimen-in-de-repo.md)). Alleen de Supabase-URL en
  publishable key mogen erin. Gitleaks draait in CI en als pre-commit hook.
- Liever een paar grotere PR's dan veel kleine. Claude mag zelf squash-mergen zodra de CI-check groen is.
- Draai vóór een push `npm run lint`, `npm test` en `npm run build`; bij UI- of auth-wijzigingen ook
  `npm run build:e2e && npm run test:e2e` (Playwright tegen nep-Supabase `e2e/mock-supabase.mjs`, zie ADR 0011).
  Raakt een nieuwe pagina een tabel of functie die de nep-Supabase niet kent, breid die dan uit.
- Geen PHP. Klein en gratis beginnen (Vercel Hobby, Supabase Free), schaal in het achterhoofd.

## Architectuur

| Onderdeel | Waar | Opmerking |
| --- | --- | --- |
| Website | Next.js 16 (App Router, `cacheComponents`) in `src/`, op Vercel | Lees `node_modules/next/dist/docs/` bij twijfel: deze Next-versie wijkt af van je trainingsdata |
| Database, auth, opslag | Supabase project `snqpcvavqmjlayvgomkq` (eu-central-1) | Postgres + PostGIS, Auth, Storage, Vault, pg_cron |
| Connectors | Supabase Edge Functions in `supabase/functions/` | `garmin-sync` (elke 10 min nieuwe activiteiten, en elke 10 min de backfill van de volledige geschiedenis), `polar-sync` (OAuth-koppeling en elke 15 min, ADR 0025), `wahoo-sync` (OAuth-koppeling, webhook `/webhook`, geschiedenis en vangnet, ADR 0026), gedeelde code in `_shared/`. `garmin-sync` draait in us-east-1 (`x-region`, ADR 0015) |
| Beheeracties | Edge Function `admin-users` | Alles wat de service role nodig heeft (uitnodigen, blokkeren, verwijderen) |
| Routebouwer | Browser → Valhalla (valhalla1.openstreetmap.de, geen sleutel), terugval OSRM. Geen serverfunctie | Logica `src/lib/route-editor.ts`, routers `src/lib/routers/`, UI `src/components/route-editor/` |

- **Geen service-role-sleutel in Vercel.** Acties die die sleutel nodig hebben lopen via een Edge Function
  die zelf controleert wie er belt (JWT → `profiles.role`).
- **Datatoegang** staat in `src/lib/*-api.ts` (`api.ts`, `profile-api.ts`, `training-api.ts`, `planner-api.ts`, `insights-api.ts`, `share-api.ts`).
  Elke functie krijgt een Supabase-client als parameter, zodat de latere Expo/Android-app dezelfde code gebruikt.
- **Pure logica** (geen React, geen Supabase) staat los en heeft tests in `tests/`:
  `src/lib/stats.ts` (splits, zones, beste prestaties), `format.ts`, `gpx.ts`, `routing.ts`, `training.ts`,
  `insights.ts` (highlights, totalen, vorm/trainingsbelasting, reeksen, mijlpalen).
  `src/lib/activity-view.ts` zet streams server-side om naar wat de activiteitpagina toont.
- Server Components halen data op binnen `<Suspense>` (vereist door `cacheComponents`). `createClient()` in
  `src/lib/supabase/server.ts` roept `await io()` aan: daarna mag je `Date.now()`/`new Date()` gebruiken. Lees de tijd
  in een Server Component dus pas ná `createClient()` (of zelf na `await io()`), anders crasht de App Shell-prefetch. Client Components
  alleen waar interactie nodig is. `usePathname` en andere request-data ook binnen `<Suspense>`.

## Datamodel (`supabase/migrations`)

| Tabel | Doel |
| --- | --- |
| `profiles` | Eén per gebruiker: naam, `role` (`admin`/`member`), `units`, hartslaginstellingen (`max_heart_rate`, `hr_zones`) |
| `invites` | Uitgenodigde e-mailadressen. Een trigger op `auth.users` weigert accounts zonder uitnodiging |
| `providers`, `connections` | Bronnen (`enabled` = te koppelen bij Instellingen) en koppelingen per gebruiker; `oauth_states` = lopende OAuth-pogingen; sleutel en bewaard bearer-token in Vault (`save_provider_key`, `save_connection_token`); `error_kind`/`error_count` voor foutmeldingen |
| `activities`, `activity_streams` | Eigen activiteitenformaat + tijdreeksen (GPS, hoogte, hartslag, snelheid, cadans, vermogen, temperatuur). `activities.route_preview` = SVG-lijntje voor de lijst (trigger). Labels `favorite`, `event_type`; `route_group` (zelfde rondje) en `route_id` (volgt opgeslagen route) zet een trigger. Lijst en tijdlijn via `search_activities`/`activity_months` |
| `sync_runs` | Logboek van synchronisaties |
| `activity_shares` | Openbare deellinks (token per activiteit). Anon leest alleen via `get_shared_activity(token)`, die `profiles.share_fields`/`share_hide_ends` in de database toepast (ADR 0018) |
| `routes` (+ view `routes_geojson`) | Opgeslagen/geplande routes (PostGIS) |
| `training_plans`, `planned_workouts` | Trainingsplannen |
| `activity_bests` | Beste tijd per afstand / hoogste vermogen per duur, per activiteit. Trigger op `activity_streams` rekent ze uit bij elke sync (zelfde logica als `stats.ts`) |
| Views `personal_records`, `activity_highlights`, `activity_weeks` | Records, highlights in de lijst (PR, top 3, langste, meeste hoogtemeters) en weektotalen. `security_invoker`, dus RLS geldt |

- RLS staat overal aan: gebruikers zien alleen eigen data; admins lezen via `is_admin()` en
  security-definer-functies (`admin_list_users`, `admin_set_role`).
- **Migraties:** toepassen via de Supabase-tool `apply_migration` én als bestand opslaan met exact de versie
  die de database teruggeeft (`supabase/migrations/<versie>_<naam>.sql`). Ze moeten gelijk blijven.
- Edge Functions uitrollen met `verify_jwt = false`; ze doen hun eigen authenticatie.
- Lopen: FIT-cadans in de streams is per been; de site verdubbelt die naar stappen per minuut.

## Toegang en rollen

- Rondje is **alleen op uitnodiging**. Registreren kan niet; `/login` heeft inloggen (wachtwoord, en Google als dat in Supabase aanstaat, ADR 0023) en wachtwoord vergeten. Dashboardinstellingen: `docs/inloggen-instellen.md`.
- Een admin nodigt uit op `/beheer`. De functie `admin-users` maakt een eenmalige link
  (`/auth/confirm?token_hash=…&type=invite`) die de admin zelf deelt; daarna kiest de gebruiker op `/welkom`
  naam en wachtwoord. Zo hangt het niet af van Supabase-mailtemplates.
- **`/auth/confirm` verifieert nooit bij een GET**: het is een pagina met een knop (Server Action `redeemLink`),
  want WhatsApp-previews en mailscanners openen links en maken eenmalige tokens anders op. Terugval: admin
  stelt een tijdelijk wachtwoord in (`set_password`). Zie `docs/help/account.md`.
- `/auth/callback` wisselt `?code=` in (Google en wachtwoord-vergeten-mail) en volgt `next`; fouten worden `/login?fout=…` (`src/lib/auth-errors.ts`).
- De eerste gebruiker is automatisch admin. Er blijft altijd minstens één admin.

## Design en componenten

- Tailwind v4. Tokens en componentklassen staan in `src/app/globals.css`:
  kleuren `brand-50…900` (geel accent; op geel altijd donkere tekst, nooit wit, hexwaarden ook in `src/lib/brand.ts`), grijs = `zinc`, grafiekkleuren `--color-chart-*`, zones `--color-zone-1…5`.
- Gebruik de klassen `btn` + `btn-primary|btn-secondary|btn-ghost|btn-danger` (+ `btn-sm`), `card` (+ `card-hover`),
  `input`, `label`, `chip`, `page-title`, `section-title`, `stat-label` in plaats van losse stijlen.
- Gedeelde componenten: `components/ui/PageHeader.tsx` (`PageHeader`, `EmptyState`, `Loading`),
  `components/ui/SportIcon.tsx`, iconen uit `lucide-react`.
- Navigatie op één plek: `src/components/nav/items.ts`. Desktop: vaste zijbalk links. Mobiel: kopbalk en
  maximaal 4 tabs onderin (Activiteiten, Routes, Inzichten, Jij). `/jij` is de verzamelpagina met
  Trainingsplan, Route plannen, Instellingen, Help en Beheer.
- Routing: per stuk tussen twee punten (`LegRouter`), direct vanuit de browser, met `LegCache`.
  Nieuwe router = nieuw bestand in `src/lib/routers/` dat een `LegRouter` exporteert; koppelen in
  `getCache()` van `RouteEditor.tsx`. Geen Vercel-functies voor routing (Hobby-limieten).
- Layout: route groups. `src/app/(app)/` = pagina's met app-schil (`(app)/layout.tsx` → `AppShell`),
  `src/app/(kaal)/` = zonder schil (login, welkom), `src/app/(publiek)/` = openbaar zonder login (deellinks; pad staat in `PUBLIC_PATHS` van `src/proxy.ts`). `.rondje-fullbleed` op een wrapper = schermvullende pagina
  (kaart-editor), vast gepositioneerd tussen de navigatie. **Geen `:has()`-CSS die de layout stuurt:** met
  `cacheComponents` houdt Next eerder bezochte pagina's verborgen in de DOM (React Activity), dus zo'n regel blijft hangen.
- Inloggen is een Server Action (`(kaal)/login/actions.ts`); uitloggen en `/welkom` doen een volledige paginalading.
- Eenheden: `profiles.units`; geef `units` door aan `km()`, `elevation()`, `pace()`, `speed()` in `format.ts`.
- Kaarten: MapLibre met de vectorkaart Liberty van OpenFreeMap (gratis, geen sleutel; ADR 0022), stijl en
  rasteralternatieven in `src/lib/map-styles.ts` (`baseStyle()`, `applyBasemap`, `withFallback`). Het deelkaartje
  tekent zijn kaart zelf uit dezelfde vectortegels (`src/lib/share-map.ts`). `components/route-editor/` (RouteEditor, RouteView,
  ElevationProfile; editorgegevens in `routes.waypoints` v2) en `components/activity/ActivityMap.tsx` (activiteit, met hover-marker en gemarkeerde stukken).

## Help

- De help staat in `docs/help/*.md` (enige bron) en verschijnt automatisch op `/help` in de app.
  Begin daar om te snappen hoe een onderdeel werkt (bv. `docs/help/garmin.md`: sync, limieten, foutsoorten).
- Nieuwe of gewijzigde feature? Werk de help in dezelfde PR bij. Opbouw: zie `docs/help/README.md`.

## Pagina's

`/` activiteiten (filters in de URL, oneindig scrollen, tijdlijn per maand; `src/lib/activity-filter.ts`, ADR 0019) · `/inzichten` totalen, trend, vorm, records, mijlpalen · `/activiteit/[id]` detail (kaart gekoppeld aan grafieken, splits, zones, beste prestaties) ·
`/activiteit/nieuw` handmatig toevoegen (plusje in kopbalk/zijbalk; RPC `create_manual_activity`, bron `manual`, optioneel route via `/routes/plannen?voor=activiteit`) ·
`/deel/[token]` openbare deelpagina (zonder login, + `kaartje?formaat=` PNG en `opengraph-image`) ·
`/routes`, `/routes/[id]`, `/routes/plannen` · `/trainingsplan` · `/jij` (mobiele verzamelpagina) · `/instellingen` (profiel, eenheden, hartslag,
koppelingen, account) · `/koppelen/[bron]` (terugkeer van Polar of Wahoo, code inwisselen; bronnen in `src/lib/oauth-connect.ts`) · `/help`, `/help/[onderwerp]` · `/beheer` (alleen admins) · `/login`, `/welkom`, `/auth/confirm` (knop die een eenmalige link verzilvert).
