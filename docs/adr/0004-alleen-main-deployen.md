# 0004. Alleen `main` deployen; PR's controleren met GitHub Actions

- Status: Geaccepteerd
- Datum: 2026-12-16

## Context

Vercel Hobby staat 100 deployments per dag toe, en ook overgeslagen builds tellen mee. Met
meerdere AI-sessies die elk branches pushen raakten we die limiet snel.

## Besluit

- `vercel.json` zet `git.deploymentEnabled` alleen aan voor `main`; feature branches krijgen geen preview.
- `scripts/vercel-ignore-build.sh` slaat builds op `main` over als alleen docs, tests, migraties of CI veranderen;
  `[skip vercel]` in het commitbericht slaat altijd over.
- Pull requests worden gecontroleerd door GitHub Actions (`.github/workflows/`): lint, unittests,
  `npm audit`, build, e2e, gitleaks en CodeQL. Gratis, want de repo is openbaar.
- Gebundeld pushen en liever een paar grotere PR's. Claude mag zelf squash-mergen als de checks groen zijn.

## Gevolgen

- Geen preview-URL per PR; visueel testen gebeurt lokaal of met de e2e-tests.
- Elke merge naar `main` is direct een productie-deploy.
- Zie `CONTRIBUTING.md` voor de werkwijze.

## Overwogen alternatieven

- Previews aanlaten: handig, maar te veel deployments op Hobby.
