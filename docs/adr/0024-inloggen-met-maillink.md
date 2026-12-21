# 0024. Inloggen met een link of code in de mail, zonder Google

- Status: Geaccepteerd
- Datum: 2026-12-22

## Context

Maarten wil dat Rondje niets van Google nodig heeft en het liefst op Europese diensten draait. Inloggen moet zo
soepel mogelijk zijn: e-mailadres invullen, mail bevestigen, klaar. Wie Rondje blijft gebruiken, hoeft nooit een
wachtwoord te kiezen.

## Besluit

- Inloggen gaat met een mail van Supabase Auth (`signInWithOtp`) met een **link en een code van 6 cijfers**. De code is
  er voor als de mail in een andere browser of op een ander apparaat opent dan de app op het startscherm.
- De link gaat naar de knop op `/auth/confirm` (ADR 0007), zodat mailscanners hem niet opmaken.
- Een wachtwoord is optioneel (Instellingen → Account). "Wachtwoord vergeten" vervalt: je logt in met de mail en
  stelt een nieuw wachtwoord in.
- De eerste keer kom je op `/welkom`: bron kiezen, optionele gegevens. Klaar = `user_metadata.setup_done`.
- Inloggen met Google is verwijderd.
- Rondje blijft op uitnodiging. De inlogpagina zegt bij een onbekend adres hetzelfde als bij een bekend adres.
- Mail versturen we via een Europese dienst. Voorkeur: Lettermint (Nederlands, SMTP). Zie `docs/inloggen-instellen.md`.

## Gevolgen

- Zonder werkende mail kan niemand zonder wachtwoord inloggen. Terugval: de beheerder maakt een inloglink of
  stelt een tijdelijk wachtwoord in; die twee hebben geen mail nodig.
- Een account is zo veilig als de mailbox van de gebruiker. Een optionele tweede stap met een authenticator-app
  (TOTP) is de logische uitbreiding; Supabase ondersteunt dat.
- Lettermint is gratis tot 300 mails per maand. Omdat sessies lang meegaan is dat ruim genoeg voor een kleine club.
  Groeit het daar voorbij, dan kost het 10 euro per maand, of kan de SMTP-instelling naar een andere dienst.

## Overwogen alternatieven

- Google (ADR 0023): afhankelijk van Google, en dat wil Maarten niet.
- Brevo (Frans, 300 mails per dag gratis): ruimer, maar vooral een marketingpakket. Goede tweede keus.
- Scaleway (Frans, 300 mails per maand gratis): vergelijkbaar, maar vraagt een volledig cloudaccount.
- Resend: Amerikaans.
- Alleen een link, zonder code: die logt je in waar de mail opent, en dat is op een telefoon niet altijd de app.
