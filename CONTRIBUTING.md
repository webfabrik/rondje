# Werkafspraken

## Branches, PR's en Vercel

Rondje draait op het gratis Hobby-plan van Vercel (max. 100 deployments per dag,
ook overgeslagen builds tellen mee). Daarom:

- **Vercel bouwt alleen `main`.** Feature branches krijgen geen preview-deployment
  (`git.deploymentEnabled` in `vercel.json`).
- **Pull requests worden gecontroleerd door GitHub Actions**, gratis voor deze openbare repo.
  Merge pas als alles groen is:
  - `ci.yml`: `check` (lint, unittests, `npm audit`, `next build`) en `e2e` (Playwright, desktop + mobiel).
  - `security.yml`: `gitleaks` (geheimen in de hele geschiedenis) en `dependency-review` (nieuwe kwetsbare pakketten).
  - `codeql.yml`: statische beveiligingsanalyse.
  - `branches-opruimen.yml`: verwijdert na een merge naar `main` de gemergede branches.
  - Dependabot opent wekelijks gebundelde update-PR's.
- **Docs-only merges bouwen niet.** `scripts/vercel-ignore-build.sh` slaat de build op `main` over
  als alleen `*.md`, `docs/`, `tests/`, migraties of CI-config veranderen. Met `[skip vercel]`
  in het commitbericht sla je een build altijd over.

## Werkwijze per PR

- Eén feature branch en één PR per onderwerp. Werk lokaal en commit zo vaak als je wilt,
  maar **push gebundeld**: liefst één keer als het werk klaar is, niet na elke kleine commit.
- Draai vóór de push lokaal `npm run lint`, `npm test` en `npm run build`
  (en bij UI/auth: `npm run build:e2e && npm run test:e2e`).
- Nieuwe architectuurkeuze? Schrijf een ADR in `docs/adr/` (zie de README daar).
- **Branch weg na de merge.** Wie merget, verwijdert de branch meteen (in GitHub: "Delete branch",
  of `gh pr merge --squash --delete-branch`). Als vangnet ruimt `branches-opruimen.yml` na elke merge
  naar `main` alle branches op waarvan de PR gemerged is en waar geen nieuwe commits op staan.
  Zet daarnaast in Settings → General "Automatically delete head branches" aan.

## Geheimen

- Nooit sleutels, tokens of wachtwoorden committen. Ze horen in Vercel-omgevingsvariabelen,
  Supabase Vault of Edge Function-secrets, en lokaal in `.env.local` (genegeerd door git).
- `npm install` zet de pre-commit hook aan (`.githooks/pre-commit`). Met [gitleaks](https://github.com/gitleaks/gitleaks)
  geïnstalleerd scant die volledig, anders op de bekendste patronen.
- Toch iets gelekt? Eerst de sleutel intrekken en vernieuwen, dan pas opruimen.
- Liever een paar grotere PR's dan veel kleine; elke merge naar `main` is een productie-deploy.
- Claude mag zelf mergen zodra de CI-check groen is (squash merge).
