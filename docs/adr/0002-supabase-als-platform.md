# 0002. Data, auth en connectors in Supabase, niet bij Vercel

- Status: Geaccepteerd
- Datum: 2026-12-16

## Context

Rondje bewaart gebruikers, activiteiten met GPS-tijdreeksen, routes (lijnen op de kaart),
trainingsplannen en API-sleutels van bronnen zoals Garmin. Er moet elk uur een connector draaien
die nieuwe activiteiten ophaalt. Later gebruikt een Android-app (Expo) dezelfde data.
Eisen: gratis beginnen, geen PHP, data in de EU, alleen eigen data zien, kunnen groeien.

Vercel is een host voor websites en serverfuncties. Het heeft **geen eigen database**: wat Vercel
onder "Storage" aanbiedt zijn koppelingen met externe aanbieders uit de Marketplace (Neon voor
Postgres, Upstash voor Redis, en ook Supabase zelf), plus Blob-opslag en Edge Config voor
kleine configuratie. Data "bij Vercel" zou dus alsnog bij een andere partij staan.

## Besluit

Supabase (project `snqpcvavqmjlayvgomkq`, Frankfurt, gratis plan) is het platform:

- **Postgres + PostGIS** voor activiteiten, streams en routes (ruimtelijke queries, GeoJSON).
- **Auth** voor inloggen, wachtwoord vergeten en uitnodigingen.
- **Row Level Security**: de database zelf dwingt af dat je alleen je eigen data ziet, ongeacht
  of de website, een script of later de app de vraag stelt.
- **Vault** voor geheimen zoals de Garmin-sleutel; de website kan die niet teruglezen.
- **Storage** voor originele .FIT-bestanden (private bucket).
- **pg_cron + Edge Functions** voor de connectors (`garmin-sync` elk uur) en beheeracties.

Vercel host alleen de website (zie [0003](0003-nextjs-op-vercel-hobby.md)) en praat met Supabase
via de publieke publishable key; alle bescherming zit in RLS.

## Gevolgen

- Website en (latere) app delen één backend en dezelfde beveiliging; Vercel blijft vervangbaar.
- Achtergrondwerk (cron, Garmin-sync) kost geen Vercel-functie-uren; Vercel Hobby heeft daar krappe
  limieten en geen cron met hoge frequentie.
- Supabase Free: 500 MB database, 1 GB opslag, 2 projecten, en een project **pauzeert na een week
  zonder activiteit** (de uurlijkse sync houdt het actief). GPS-streams zijn het grootste deel van de
  data; bij groei naar het betaalde plan (Pro) of streams comprimeren/archiveren in Storage.
- Twee diensten om te beheren in plaats van één.

## Overwogen alternatieven

- **Vercel + Neon Postgres (Marketplace)**: wel Postgres, maar auth, opslag, geheimen, cron en RLS-auth
  moeten we dan zelf bouwen of bij weer andere diensten halen.
- **Firebase**: geen SQL/PostGIS; routes en ruimtelijke queries worden lastig.
- **Eigen server (VPS)**: meer controle, maar onderhoud, back-ups en beveiliging zelf doen.
