# 0008. Geen service-role-sleutel in Vercel; beheeracties via Edge Functions

- Status: Geaccepteerd
- Datum: 2026-12-16

## Context

Sommige acties (uitnodigen, blokkeren, verwijderen, connectors die voor iedereen schrijven) hebben de
Supabase service-role-sleutel nodig, die RLS omzeilt. Lekt die sleutel, dan ligt alle data open.

## Besluit

- De service-role-sleutel staat **niet** in Vercel en niet in de repo.
- Zulke acties lopen via een Supabase Edge Function (`admin-users`, `garmin-sync`) die zelf controleert
  wie er belt (JWT → `profiles.role`, of het cron-geheim uit Vault). Functies uitrollen met
  `verify_jwt = false` omdat ze hun eigen authenticatie doen.
- De website gebruikt alleen de publishable key; admins lezen extra via `is_admin()` en security-definer-functies.

## Gevolgen

- Een gehackte of verkeerd ingestelde Vercel-omgeving geeft geen toegang tot andermans data.
- Elke nieuwe beheeractie vraagt een (kleine) Edge Function of security-definer-functie.

## Overwogen alternatieven

- Service-role-sleutel als Vercel-omgevingsvariabele met Next.js-routes: eenvoudiger, maar één lek = alles open.
