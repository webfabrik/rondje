---
title: Over deze help
description: Hoe de help is opgebouwd en hoe je er een onderwerp aan toevoegt.
order: 99
---

# Over deze help

Deze help is er voor twee soorten lezers: **jij als gebruiker** van Rondje, en **wie er verder aan bouwt**
(Maarten of een AI-assistent). Elk onderwerp begint met wat je als gebruiker moet weten en eindigt met een
stuk *Voor ontwikkelaars* met de technische details.

## Waar staat het?

- In de repo: `docs/help/*.md`. Dit is de enige bron.
- In de app: **Help** (in de zijbalk, of op mobiel via *Jij*). De app leest dezelfde bestanden bij het bouwen,
  dus wat hier staat, staat ook op de site na de volgende deploy.

## Een onderwerp toevoegen

1. Maak een bestand `docs/help/<onderwerp>.md` (kleine letters, streepjes, bv. `routes-plannen.md`).
2. Zet bovenaan een kopje met `title`, `description` en `order` (lager = hoger in de lijst):

   ```md
   ---
   title: Routes plannen
   description: Zo maak je een route en wat de routebouwer kan.
   order: 20
   ---
   ```

3. Schrijf in gewoon Nederlands, kort, met kopjes (`##`). Leg eerst uit wat de gebruiker ziet en doet,
   daarna pas hoe het werkt.
4. Sluit af met `## Voor ontwikkelaars`: welke bestanden, tabellen en functies erbij horen, en waar je op moet letten.
5. Klaar: de app toont het nieuwe onderwerp automatisch op `/help`.

Werk de help bij in dezelfde PR als de feature, dan loopt hij nooit achter.
