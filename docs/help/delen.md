---
title: Activiteiten delen
description: Een openbare link en een deelkaartje maken, en kiezen wat anderen zien.
order: 15
---

# Activiteiten delen

Je kunt elke activiteit delen met iedereen, ook met mensen zonder Rondje-account.

## Een activiteit delen

1. Open de activiteit en kies **Delen** (rechtsboven).
2. Kies **Deellink maken**. Je krijgt een link als `rondje.webfabrik.nl/deel/…` en een **deelkaartje**.
3. Kies het formaat van het kaartje: **Vierkant** (feed, WhatsApp), **Story** (Instagram/WhatsApp-status) of
   **Liggend**, en de kleur: **Donker** (kaart over het hele kaartje) of **Licht** (kaart met een wit vlak voor
   de cijfers). Je route staat op een echte kaart met water, groen en wegen.
4. **Delen…** opent op je telefoon het deelmenu met het kaartje en de link erbij. Op de computer wordt de link
   gekopieerd. Met **Kaartje** download je alleen de afbeelding.

Plak je de link in WhatsApp, Signal of Slack, dan verschijnt het liggende, donkere kaartje vanzelf als voorbeeld.

## Wat zien anderen?

Standaard alles wat jij ook ziet, behalve het .FIT-bestand en wat alleen voor jou is (opslaan als route).
In **Instellingen › Delen** kies je:

- **Alles delen** of een **eigen selectie**: kaart, starttijd, snelheid, hoogte, hartslag, vermogen, cadans,
  calorieën, temperatuur, grafieken en splits. Afstand, tijd, titel en datum deel je altijd.
- **Start en finish verbergen**: de eerste en laatste 200 m van de route komen niet op de kaart of het kaartje,
  zodat niemand ziet waar je woont.

Een wijziging geldt meteen voor al je deellinks, ook die je al eerder hebt gestuurd.

## Een link intrekken

Kies **Link intrekken** in het deelvenster, of bij **Instellingen › Delen › Gedeelde activiteiten**. Daarna werkt
de link niet meer. Deel je opnieuw, dan krijg je een nieuwe link. Een kaartje dat iemand al heeft gedownload
of dat al in een chat staat, blijft daar natuurlijk staan.

## Voor ontwikkelaars

- Besluit: [ADR 0018](../adr/0018-openbare-deellinks.md).
- Tabel `activity_shares` (token, activity_id, user_id) en profielkolommen `share_fields` (null = alles) en
  `share_hide_ends`. Migratie `20261220141125_activity_shares.sql`.
- `get_shared_activity(p_token)`: security definer, uitvoerbaar door `anon`. Filtert in de database; nieuwe
  deelbare gegevens hier én in `SHARE_FIELDS` (`src/lib/share.ts`) toevoegen.
- Pagina `src/app/(publiek)/deel/[token]/` (geen app-schil; `/deel/` staat open in `src/proxy.ts`),
  kaartje `kaartje/route.ts` (`?formaat=vierkant|staand|liggend&thema=donker|licht`) en `opengraph-image.tsx`.
  Tekenen: `src/lib/share-card.tsx` (next/og), paden en keuzes: `src/lib/share.ts`, data: `src/lib/share-api.ts`.
- De kaart op het kaartje: `src/lib/share-map.ts` haalt vectortegels van OpenFreeMap op en tekent water, groen en
  wegen zelf als SVG ([ADR 0022](../adr/0022-kaarten-openfreemap.md)). Lukt dat niet, dan komt alleen de route op
  het kaartje.
- Deelknop `components/activity/ShareButton.tsx`, instellingen `components/settings/ShareSettingsForm.tsx`.
- `metadataBase` staat op `SITE_URL` (`src/config.ts`), zodat linkpreviews een absolute afbeeldings-URL hebben.
