# 0023. Inloggen met Google naast wachtwoord, alleen voor genodigden

- Status: Vervangen door [0024](0024-inloggen-met-maillink.md)
- Datum: 2026-12-21

## Context

Inloggen kan alleen met een wachtwoord. Dat is gedoe op een telefoon, en "wachtwoord vergeten" is de zwakste
schakel: die hangt af van mail. Gebruikers hebben bijna allemaal een Google-account. Rondje blijft alleen op
uitnodiging (ADR 0007).

## Besluit

- Inloggen met Google via Supabase Auth (OAuth met PKCE), naast e-mailadres en wachtwoord.
- De poort verandert niet: de trigger `auth_users_invite_only` weigert ook Google-adressen zonder uitnodiging.
  `/auth/callback` vertaalt die weigering naar een duidelijke melding op `/login`.
- De knop volgt de openbare instellingen van Supabase (`/auth/v1/settings`, vijf minuten in de cache). Staat Google
  daar uit, of zijn de instellingen niet bereikbaar, dan toont `/login` alleen het wachtwoordformulier.
- Supabase koppelt een Google-login aan het bestaande account met hetzelfde e-mailadres.

## Gevolgen

- Geen sleutel in Vercel of de repo: client-ID en secret staan alleen in Supabase. Instellen: `docs/inloggen-instellen.md`.
- Wie met een ander Google-adres inlogt dan waarop hij is uitgenodigd, komt er niet in. Daarom toont Google altijd
  de accountkeuze (`prompt=select_account`).
- Google ziet wie er wanneer bij Rondje inlogt. Wie dat niet wil, gebruikt een wachtwoord.
- Een nieuw domein vraagt een aanpassing bij Supabase (Site URL, Redirect URLs) en Google.

## Overwogen alternatieven

- Passkeys: het prettigst, maar in Supabase nog experimenteel, en gebonden aan het domein. Na een
  domeinwissel moet iedereen een nieuwe maken. Opnieuw bekijken zodra het domein vaststaat.
- Inloglink per mail: hangt net als wachtwoord vergeten af van mail, en is elke keer wachten.
- Apple: vraagt een betaald ontwikkelaarsaccount (99 dollar per jaar).
- Een omgevingsvariabele voor de knop: een tweede plek die gelijk moet lopen met Supabase, en een extra deploy.
