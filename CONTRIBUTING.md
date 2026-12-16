# Werkafspraken

## Branches, PR's en Vercel

Rondje draait op het gratis Hobby-plan van Vercel (max. 100 deployments per dag,
ook overgeslagen builds tellen mee). Daarom:

- **Vercel bouwt alleen `main`.** Feature branches krijgen geen preview-deployment
  (`git.deploymentEnabled` in `vercel.json`).
- **Pull requests worden gecontroleerd door GitHub Actions** (`.github/workflows/ci.yml`:
  lint, tests en `next build`). Dat is gratis voor deze openbare repo. Merge pas als die check groen is.
- **Docs-only merges bouwen niet.** `scripts/vercel-ignore-build.sh` slaat de build op `main` over
  als alleen `*.md`, `docs/`, `tests/`, migraties of CI-config veranderen. Met `[skip vercel]`
  in het commitbericht sla je een build altijd over.

## Werkwijze per PR

- Eén feature branch en één PR per onderwerp. Werk lokaal en commit zo vaak als je wilt,
  maar **push gebundeld**: liefst één keer als het werk klaar is, niet na elke kleine commit.
- Draai vóór de push lokaal `npm run lint`, `npm test` en `npm run build`.
- Liever een paar grotere PR's dan veel kleine; elke merge naar `main` is een productie-deploy.
- Claude mag zelf mergen zodra de CI-check groen is (squash merge).
