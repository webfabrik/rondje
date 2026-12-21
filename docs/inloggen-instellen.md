# Inloggen instellen in Supabase

Deze instellingen staan niet in de code. Ze kunnen alleen in de dashboards van Supabase en de maildienst.
Verhuist Rondje naar een ander domein? Loop dan alle stappen opnieuw langs en vervang `rondje.webfabrik.nl`.

Waarom dit nodig is: de ingebouwde mailserver van Supabase stuurt alleen naar leden van de Supabase-organisatie, en
op 21 december 2026 stond de Site URL nog op `http://localhost:3000`. Zonder deze stappen werkt de inlogmail niet.

## 1. Adres van de site

[Authentication → URL Configuration](https://supabase.com/dashboard/project/snqpcvavqmjlayvgomkq/auth/url-configuration):

- **Site URL:** `https://rondje.webfabrik.nl`
- **Redirect URLs:** `https://rondje.webfabrik.nl/**`, en `http://localhost:3000/**` om lokaal te ontwikkelen.

## 2. Maildienst: Lettermint

Lettermint is Nederlands en gratis tot 300 mails per maand (keuze: ADR 0024).

1. Maak een account en project op [lettermint.co](https://lettermint.co) en voeg het domein toe waar je vandaan
   mailt. Zet de DNS-records die Lettermint toont bij mijn.host en wacht tot het domein geverifieerd is.
2. Zet SMTP aan bij de projectinstellingen en kopieer het API-token van het project
   ([uitleg](https://lettermint.co/docs/guides/send-email-with-smtp)).
3. Vul in Supabase bij [Authentication → Emails → SMTP Settings](https://supabase.com/dashboard/project/snqpcvavqmjlayvgomkq/auth/smtp) in:
   host `smtp.lettermint.co`, poort `587`, gebruiker `lettermint`, wachtwoord = het token, afzender bijvoorbeeld
   `inloggen@<jouw domein>` met naam `Rondje`. Het token hoort alleen daar, nooit in de repo (ADR 0009).

## 3. Mailtekst

Plak bij [Emails → Templates](https://supabase.com/dashboard/project/snqpcvavqmjlayvgomkq/auth/templates) de inhoud van
[`supabase/templates/inloggen.html`](../supabase/templates/inloggen.html) met onderwerp *Inloggen bij Rondje* in
**twee** templates: **Magic Link** (bestaande accounts) en **Confirm signup** (eerste keer).

## Testen

Vraag op `/login` een mail aan met een adres dat géén lid is van de Supabase-organisatie. Controleer dat er een knop
en een code in staan, en probeer ze allebei (elke mail werkt één keer).
