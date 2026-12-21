# Inloggen instellen in Supabase

Deze instellingen staan niet in de code. Ze kunnen alleen in de dashboards van Supabase, Resend en Google.
Verhuist Rondje naar een ander domein? Loop dan alle stappen opnieuw langs en vervang `rondje.webfabrik.nl`.

Stand op 21 december 2026: niets hiervan is gedaan. De Site URL staat op `http://localhost:3000`, dus een
resetlink uit de mail opent niet Rondje. Ook stuurt de ingebouwde mailserver van Supabase alleen naar leden van
de Supabase-organisatie, dus andere gebruikers krijgen helemaal geen mail.

## 1. Adres van de site (2 minuten)

[Authentication → URL Configuration](https://supabase.com/dashboard/project/snqpcvavqmjlayvgomkq/auth/url-configuration):

- **Site URL:** `https://rondje.webfabrik.nl`
- **Redirect URLs:** voeg `https://rondje.webfabrik.nl/**` toe, en `http://localhost:3000/**` om lokaal te ontwikkelen.

## 2. Wachtwoord vergeten: mail via Resend (10 minuten)

1. Maak in Resend een [API-sleutel](https://resend.com/api-keys) met alleen *Sending access* voor het domein waar
   je vandaan mailt. Dat domein moet in Resend geverifieerd zijn.
2. Vul in Supabase bij [Authentication → Emails → SMTP Settings](https://supabase.com/dashboard/project/snqpcvavqmjlayvgomkq/auth/smtp) in:
   host `smtp.resend.com`, poort `465`, gebruiker `resend`, wachtwoord = de API-sleutel, afzender bijvoorbeeld
   `rondje@<jouw domein>` met naam `Rondje`. De sleutel hoort alleen daar, nooit in de repo (ADR 0009).
3. Plak bij [Emails → Templates → Reset password](https://supabase.com/dashboard/project/snqpcvavqmjlayvgomkq/auth/templates)
   de inhoud van [`supabase/templates/wachtwoord-vergeten.html`](../supabase/templates/wachtwoord-vergeten.html), met
   onderwerp *Nieuw wachtwoord voor Rondje*. Die link gaat via de knop op `/auth/confirm` en werkt daardoor op elk
   apparaat en overleeft mailscanners.

Testen: kies op `/login` **Wachtwoord vergeten?** met een adres dat géén lid is van de Supabase-organisatie.

## 3. Inloggen met Google (10 minuten)

1. Maak in de [Google Cloud Console](https://console.cloud.google.com/auth/overview) een project en vul het
   toestemmingsscherm in: type **External**, naam Rondje. Alleen de standaardgegevens (e-mail, profiel) zijn nodig.
2. Maak bij [Clients](https://console.cloud.google.com/auth/clients) een OAuth-client van het type **Web application**:
   - Authorized JavaScript origins: `https://rondje.webfabrik.nl`
   - Authorized redirect URIs: `https://snqpcvavqmjlayvgomkq.supabase.co/auth/v1/callback`
3. Zet de app bij *Audience* op **In production**. In de teststand kunnen alleen testgebruikers inloggen die je daar invult.
4. Vul client-ID en secret in bij [Authentication → Sign In / Providers → Google](https://supabase.com/dashboard/project/snqpcvavqmjlayvgomkq/auth/providers)
   en zet Google aan.

Binnen ongeveer vijf minuten verschijnt **Doorgaan met Google** op `/login`; er is geen deploy nodig.
Doe stap 1 eerst, anders komt iedereen na Google op `localhost` uit.
