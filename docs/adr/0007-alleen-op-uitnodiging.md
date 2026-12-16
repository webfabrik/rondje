# 0007. Alleen op uitnodiging, met deelbare uitnodigingslink

- Status: Geaccepteerd
- Datum: 2026-12-16

## Context

Rondje is voor Maarten en een klein wielrenclubje, niet voor het publiek. Supabase-mailtemplates en
de Site URL zijn lastig goed in te stellen zonder Management API-toegang.

## Besluit

- Registreren kan niet. Een trigger op `auth.users` weigert accounts zonder rij in `invites`.
- Een admin nodigt uit op `/beheer`. Edge Function `admin-users` maakt een eenmalige link
  (`/auth/confirm?token_hash=…&type=invite`) die de admin zelf deelt (WhatsApp, mail); daarna kiest de
  gebruiker op `/welkom` naam en wachtwoord.
- `/auth/confirm` verzilvert het token **pas na een klik** (formulier + Server Action), nooit bij een GET.
  Linkvoorbeelden (WhatsApp) en mailscanners openen de link en maakten hem anders ongeldig (16 dec 2026).
- Als terugval kan een admin een tijdelijk wachtwoord instellen (`set_password`), zonder link.
- Rollen in `profiles.role` (`admin`/`member`). De eerste gebruiker is admin; er blijft altijd minstens één admin.

## Gevolgen

- Werkt zonder afhankelijkheid van Supabase-mails; alleen "wachtwoord vergeten" gebruikt nog mail.
- In de Supabase-instellingen staan signups technisch nog aan; de trigger is de echte poort.

## Overwogen alternatieven

- Open registratie met goedkeuring achteraf: onnodig risico voor een besloten groep.
- Supabase `inviteUserByEmail`: afhankelijk van mailtemplate en Site URL.
