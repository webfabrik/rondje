# 0009. Geen geheimen in de repo: gitleaks, pre-commit hook en push protection

- Status: Geaccepteerd
- Datum: 2026-12-16

## Context

De repo `webfabrik/rondje` is openbaar. Een gelekte sleutel (Supabase secret/service role, Garmin,
GitHub-token, DNS-API) is direct misbruikbaar en blijft in de git-geschiedenis staan, ook na verwijderen.

## Besluit

Drie lagen:

1. **Lokaal, vóór de commit**: `.githooks/pre-commit` draait `gitleaks` op de gestagede wijzigingen
   (of, zonder gitleaks, een basiscontrole op bekende patronen en `.env`-bestanden). `npm install`
   activeert de hook via het `prepare`-script (`core.hooksPath`).
2. **In CI**: `.github/workflows/security.yml` scant de hele git-geschiedenis met gitleaks bij elke PR,
   elke push naar `main` en wekelijks. Regels in `.gitleaks.toml`: de standaardset plus Supabase
   secret keys en service-role-JWT's.
3. **Bij GitHub**: secret scanning met push protection (gratis voor openbare repo's) blokkeert een push
   met een bekend sleutelformaat al op de server. Aanzetten: Settings → Advanced Security.

Bewust toegestaan: de Supabase **publishable** key (`sb_publishable_…`) en project-URL. Die zijn bedoeld
voor de browser en staan in elke pagina; de data is beschermd door RLS
([0002](0002-supabase-als-platform.md)).

## Gevolgen

- Geheimen horen in Vercel-omgevingsvariabelen, Supabase Vault of Edge Function-secrets; lokaal in
  `.env.local` (staat in `.gitignore`).
- **Toch gelekt?** Eerst de sleutel intrekken en vernieuwen bij de aanbieder; daarna pas opruimen.
  Geschiedenis herschrijven helpt niet meer zodra iets openbaar gepusht is.
- Controle 16 dec 2026: de volledige geschiedenis (17 commits) bevat alleen de publishable key.

## Overwogen alternatieven

- `gitleaks-action`: vraagt voor organisatie-repo's een licentiesleutel; we draaien de binary zelf
  (met checksumcontrole).
- Alleen GitHub push protection: herkent alleen bekende formaten van partners, en pas bij de push.
