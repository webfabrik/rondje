# 0021. Verwijderde activiteiten blijven weg via een uitsluitlijst

- Status: Geaccepteerd
- Datum: 2026-12-20

## Context

Een gebruiker wil een activiteit kunnen weggooien, bijvoorbeeld een rit waarbij de fietscomputer aan bleef op
een speedboot. De Garmin-sync bepaalt welke activiteiten nieuw zijn door te kijken of de bron-id al in
`activities` staat. Een gewone delete zou de activiteit dus bij de volgende sync of backfill terugbrengen.

## Besluit

Verwijderen loopt alleen via de databasefunctie `delete_activity(p_id)`. Die legt `(user_id, provider_id,
source_id)` vast in de tabel `excluded_activities` en verwijdert daarna de activiteit (streams, records en
deellinks gaan mee via `on delete cascade`). `knownSourceIds()` in de connectors telt uitgesloten bron-id's als
bekend, zodat ze nooit opnieuw worden opgehaald. De directe delete-policy op `activities` is weggehaald, zodat
er geen verwijderpad zonder uitsluiting bestaat. Het originele bestand in Storage ruimt de site op via de
Storage-API (directe SQL-deletes op `storage.objects` zijn geblokkeerd); daarvoor is er een delete-policy op de
eigen map in `activity-files`.

## Gevolgen

- Werkt voor elke toekomstige connector die `knownSourceIds()` gebruikt.
- De uitsluiting blijft staan, ook als de koppeling opnieuw wordt gemaakt. Terugzetten kan nu alleen in de
  database (rij uit `excluded_activities` halen en de backfill opnieuw laten lopen).
- Mislukt het opruimen van het bestand, dan blijft er een los .FIT-bestand achter. Dat is acceptabel.

## Overwogen alternatieven

- Activiteit verbergen met een vlag (`hidden`): elke query, view en statistiek zou die vlag moeten kennen.
- Een trigger die bij elke delete een uitsluiting maakt: dan zouden ook cascades (account weg) en beheeracties
  uitsluitingen opleveren, en is minder duidelijk wat de bedoeling was.
