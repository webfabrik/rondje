# 0001. We houden architectuurbeslissingen bij in ADR's

- Status: Geaccepteerd
- Datum: 2026-12-16

## Context

Rondje is in korte tijd gebouwd, deels door AI-assistenten in losse sessies. Keuzes (waar data staat,
welke router, hoe uitnodigen) zaten verspreid in PR's, `AGENTS.md` en gesprekken. Maarten vroeg
terecht "waarom staat de data in Supabase en niet bij Vercel?": dat moet je kunnen nalezen.

## Besluit

Architectuurbeslissingen staan als korte Architecture Decision Records in `docs/adr/`, in het
Nederlands, één bestand per beslissing. Nieuwe keuzes krijgen een ADR in dezelfde PR als de code.
`AGENTS.md` verwijst hiernaar zodat assistenten ze lezen voordat ze iets omgooien.

## Gevolgen

- Iets meer schrijfwerk per PR; minder opnieuw uitzoeken en minder per ongeluk teruggedraaide keuzes.
- Docs-only wijzigingen triggeren geen Vercel-build (`scripts/vercel-ignore-build.sh` slaat `docs/` over).

## Overwogen alternatieven

- Alleen `AGENTS.md`: goed als samenvatting van *hoe*, maar niet van *waarom* en welke alternatieven afvielen.
- Wiki/Notion: raakt los van de code en de PR's.
