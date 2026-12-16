# 0011. Functionele tests met Playwright tegen een nep-Supabase

- Status: Geaccepteerd
- Datum: 2026-12-16

## Context

Unittests (`tests/`) dekken pure logica, maar bugs als "inloggen doet niets" of "menu verdwijnt"
ontstaan in het samenspel van Next.js, router-cache en Supabase-sessies. Die wil je in een echte browser
testen, op elke PR, zonder een echt Supabase-project of geheimen in CI.

## Besluit

- **Playwright** (`e2e/`, `playwright.config.ts`) draait tegen een productiebuild (`next start`), op
  desktop en mobiel (Pixel 7).
- `e2e/mock-supabase.mjs` is een klein nep-Supabase (Auth + REST) met één testgebruiker. De build voor de
  tests wijst daar naartoe (`npm run build:e2e`, `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`).
- Tests: niet-ingelogd doorsturen naar `/login`, foutmelding bij verkeerd wachtwoord, inloggen,
  wachtwoord vergeten, menu zichtbaar na inloggen, navigeren tussen hoofdpagina's, instellingen.
- CI-job `e2e` in `.github/workflows/ci.yml`; bij falen staan rapport en traces als artifact bij de run.

## Gevolgen

- Snel (±10 s tests) en zonder geheimen; geen risico voor productiedata.
- De nep-Supabase kent alleen wat de tests nodig hebben. Nieuwe pagina's of queries kunnen een uitbreiding
  vragen (lege lijsten werken vanzelf). RLS en databasefuncties test dit níet.
- Lokaal: `npm run build:e2e && npm run test:e2e` (eenmalig `npx playwright install chromium`).

## Overwogen alternatieven

- **Testproject in Supabase**: test ook RLS, maar vraagt geheimen in CI en het gratis plan heeft maar
  2 projecten. Kan later als aparte job.
- **Lokale Supabase via Docker (`supabase start`)**: realistischer, maar trager (minuten opstarttijd).
