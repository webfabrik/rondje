# 0017. Openbare deellinks met een geheim token, gefilterd in de database

- Status: Geaccepteerd
- Datum: 2026-12-20

## Context

Rondje is alleen op uitnodiging ([0007](0007-alleen-op-uitnodiging.md)), maar Maarten wil een rit kunnen laten
zien aan iedereen, met een mooi kaartje in WhatsApp en andere apps (zoals Strava dat doet). Wie de link opent
heeft geen account. De site heeft geen service-role-sleutel ([0008](0008-service-role-alleen-in-edge-functions.md)),
dus de openbare pagina leest met de publishable key, net als ieder ander op internet dat kan.
Per gebruiker is instelbaar wat er gedeeld wordt (standaard alles).

## Besluit

- Een deellink is `/deel/<token>`, met een willekeurig token van 16 tekens (96 bits) in de tabel
  `activity_shares` (één per activiteit). Intrekken = de rij verwijderen; opnieuw delen geeft een nieuw token.
- Anon mag de tabellen zelf niet lezen. Alleen de security-definer-functie `get_shared_activity(token)` is voor
  `anon` uitvoerbaar. Die past de deelinstellingen van de eigenaar (`profiles.share_fields`, `share_hide_ends`)
  **in de database** toe: wat niet gedeeld wordt, verlaat de server nooit (ook niet via de API).
- Instellingen gelden live, ook voor eerder gedeelde links. `share_fields = null` betekent alles, zodat nieuwe
  onderdelen er vanzelf bij komen.
- Het deelkaartje (vierkant, story, liggend) wordt op verzoek getekend met `next/og` (route en hoogteprofiel als
  SVG, geen kaarttegels). Het liggende kaartje is ook de `og:image` voor linkpreviews.
- Deelpagina's krijgen `noindex`; ze zijn openbaar, niet vindbaar.

## Gevolgen

- Wie de link heeft, kan hem doorsturen. Dat is de bedoeling; daarom kun je intrekken en start/finish verbergen.
- Elk kaartje kost een functieaanroep op Vercel; de PNG's worden 5 minuten gecachet.
- Nieuwe deelbare gegevens: toevoegen aan `get_shared_activity` én `src/lib/share.ts` (`SHARE_FIELDS`).

## Overwogen alternatieven

- Activiteit publiek maken via een RLS-policy op `activities`: dan zijn álle kolommen en streams leesbaar,
  ook wat de eigenaar wilde verbergen.
- Filteren in Next.js: kan alleen veilig met de service-role-sleutel in Vercel, en die willen we daar niet.
- Kaartje met echte kaarttegels: zwaarder, afhankelijk van een tegelserver en OSM-gebruiksregels.
