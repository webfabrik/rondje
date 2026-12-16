# 0010. Afhankelijkheden bewaken: Dependabot, npm audit, dependency review en CodeQL

- Status: Geaccepteerd
- Datum: 2026-12-16

## Context

De site leunt op npm-pakketten (Next.js, Supabase, MapLibre, ...) en GitHub Actions. Kwetsbaarheden
daarin wil je snel zien, zonder elke dag PR's te krijgen (elke merge naar `main` is een productie-deploy).
Alles moet binnen het gratis GitHub-plan passen; voor openbare repo's zijn Actions-minuten op standaard
runners, Dependabot, code scanning en secret scanning gratis.

## Besluit

- **Dependabot** (`.github/dependabot.yml`): npm wekelijks, GitHub Actions maandelijks; minor- en
  patch-updates gebundeld in één PR, beveiligingsupdates los.
- **npm audit** in de CI-job `check`: faalt bij kwetsbaarheden van niveau `high` of hoger.
- **Dependency review** bij elke PR: blokkeert nieuwe pakketten met bekende `high`-kwetsbaarheden.
  Vereist dat de dependency graph aanstaat; tot dan staat de job op `continue-on-error`.
- **CodeQL** (`.github/workflows/codeql.yml`): statische analyse van TypeScript en workflows
  (`security-extended`) bij PR's, op `main` en wekelijks; resultaten onder Security → Code scanning.

## Gevolgen

- Af en toe een Dependabot-PR om te mergen als de checks groen zijn.
- Een nieuw gevonden kwetsbaarheid kan een PR laten falen die er niets mee te maken heeft; dan eerst de
  update mergen.
- Dependabot-meldingen en automatische beveiligingsupdates zet je aan onder Settings → Advanced Security.

## Overwogen alternatieven

- Snyk/Socket: meer functies, maar extra account en limieten; GitHub's eigen tools volstaan nu.
- Renovate: flexibeler dan Dependabot, maar extra app; Dependabot is ingebouwd.
