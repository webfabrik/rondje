# 0016. Volledige Garmin-geschiedenis in batches, zonder de oude .FIT-bestanden

- Status: Geaccepteerd
- Datum: 2026-12-16

## Context

De gewone sync kijkt bij de eerste keer 90 dagen terug en daarna alleen naar nieuwere activiteiten.
Gebruikers hebben vaak jaren aan geschiedenis bij Garmin (honderden tot duizenden activiteiten). Beperkingen:
Garmin mag rate-limiten zonder vaste cijfers, een Edge Function mag maximaal 150 s lopen, en het gratis
Supabase-plan heeft 1 GB opslag en 500 MB database. Een .FIT-bestand is gemiddeld zo'n 120 KB, de
tijdreeksen in de database zo'n 50 KB per activiteit.

## Besluit

- Een aparte **backfill** per koppeling (`connections.backfill_*`), gestart met een knop bij Instellingen of
  door een admin bij Beheer (`request_garmin_backfill`).
- De cron-taak `garmin-backfill` draait elke 10 minuten; per koppeling hooguit één batch van 15 activiteiten,
  daarna minstens 9 minuten pauze (60 na een rate limit, 30 na een andere fout). De voortgang
  (`backfill_before`) staat in de database, dus een batch die mislukt gaat de volgende keer verder.
- Voor backfill-activiteiten bewaren we **alleen de samenvatting en tijdreeksen, niet het .FIT-bestand**.
  Nieuwe activiteiten via de gewone sync houden hun .FIT wel.

## Gevolgen

- 1.000 activiteiten kosten zo'n 11 uur en ongeveer 50 MB database. Zonder .FIT besparen we ~120 MB opslag per 1.000.
- Oude activiteiten hebben geen "download .FIT"-knop. Garmin bewaart het origineel; we kunnen het later per stuk ophalen.
- Rustig tempo: ~90 Garmin-verzoeken per uur per gebruiker tijdens een backfill.

## Overwogen alternatieven

- Alles in één run: past niet in de tijdslimiet en vraagt om een rate limit.
- Wel .FIT bewaren: past bij één gebruiker nog, maar met een clubje snel tegen de 1 GB.
- Tempo hoger (elke minuut): sneller klaar, groter risico op een blokkade door Garmin.
