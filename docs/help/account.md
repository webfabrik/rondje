---
title: Account, uitnodigen en inloggen
description: Hoe je iemand uitnodigt, wat je doet als een link niet werkt en hoe wachtwoord vergeten werkt.
order: 5
---

# Account, uitnodigen en inloggen

Rondje is alleen op uitnodiging. Registreren kan niet: een beheerder nodigt je uit.

## Iemand uitnodigen (beheerders)

1. Ga naar **Beheer** (zijbalk, of op mobiel via *Jij*).
2. Vul het e-mailadres in en kies **Uitnodigen**.
3. Deel de link via **WhatsApp**, **Mailen** of **Kopiëren**.

De ontvanger opent de link en ziet een pagina met de knop **Account activeren**. Pas bij die klik wordt de link
gebruikt. Daarna kiest de nieuwe gebruiker een naam en wachtwoord.

Een link werkt **één keer** en is **beperkt geldig** (standaard 1 uur).

## De link werkt niet

Melding *"Deze link is verlopen of al gebruikt"*? Dan kan de beheerder bij die gebruiker in **Beheer**:

- **Nieuwe link** of **Inloglink**: maakt een verse eenmalige link (bij iemand die nog nooit ingelogd heeft
  een nieuwe uitnodiging, anders een link om een nieuw wachtwoord te kiezen).
- **Wachtwoord**: stelt meteen een tijdelijk wachtwoord in. Dat verloopt niet en heeft geen link nodig.
  Geef het door; de gebruiker logt in met e-mailadres en dat wachtwoord en wijzigt het daarna bij
  **Instellingen → Account**.

## Wachtwoord vergeten

Kies op de inlogpagina **Wachtwoord vergeten?** en vul je e-mailadres in. Je krijgt een mail met een link
waarmee je een nieuw wachtwoord kiest. Geen mail binnen een paar minuten? Kijk in je spam, of vraag de beheerder
om een inloglink of tijdelijk wachtwoord.

## Rondje als app op je telefoon

Open Rondje in Chrome (Android) of Safari (iPhone) en kies **Toevoegen aan startscherm** (Chrome: menu ⋮ →
*App installeren*; Safari: deelknop → *Zet op beginscherm*). Je krijgt het petrolkleurige Rondje-icoon en de app opent
zonder adresbalk.

**Hoe lang blijf je ingelogd?** Zolang je de app af en toe gebruikt, blijf je ingelogd: de sessie wordt op de
achtergrond steeds verlengd. Je hoeft alleen opnieuw in te loggen als je zelf uitlogt, je wachtwoord wijzigt of
je browsergegevens wist. Opent de app toch op het inlogscherm terwijl je nog ingelogd bent, dan stuurt Rondje je
meteen door.

Had je Rondje al op je startscherm gezet vóór 20 december 2026? Verwijder het icoon en voeg het opnieuw toe: dan
krijg je het nieuwe icoon en start de app op je activiteiten in plaats van op het inlogscherm.

## Voor ontwikkelaars

- **Waarom eerst een knop?** WhatsApp, iMessage en mailscanners openen een link om een voorbeeld te tonen.
  Toen `/auth/confirm` het token bij een GET verzilverde, was de link al gebruikt voordat de ontvanger klikte
  (zichtbaar in de Supabase-authlogs: eerst een geslaagde `/verify` vanaf een server, dan `otp_expired`).
  Nu is `src/app/(kaal)/auth/confirm/page.tsx` een pagina met een formulier; de Server Action `redeemLink`
  (`actions.ts` ernaast) doet `verifyOtp({ token_hash, type })` pas bij de POST.
- Links maken: Edge Function `admin-users` (`invite`, `login_link`, `set_password`). Die laatste zet het
  wachtwoord via `auth.admin.updateUserById` en bevestigt meteen het e-mailadres.
- Wachtwoord vergeten: `resetPasswordForEmail` met `redirectTo` `/auth/callback?next=/welkom` (PKCE: werkt in
  dezelfde browser). Betrouwbaarder is de Supabase-mailtemplate *Reset password* laten wijzen naar
  `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/welkom`: dan gaat ook de
  mail-link via de knop en werkt hij op elk apparaat. Zet daarvoor in Supabase ook de **Site URL** op
  `https://rondje.webfabrik.nl`.
- e2e: `e2e/uitnodiging.spec.ts` (preview-GET maakt de link niet ongeldig, eenmalig gebruik, herstellink).
- **App-icoon:** `src/app/manifest.ts` (web-app-manifest, `start_url` `/`) en de iconen in `public/icons/`,
  `src/app/icon.svg`, `apple-icon.png` en `favicon.ico`. Opnieuw maken na een logowijziging:
  `node scripts/maak-app-iconen.mjs`. `/manifest.webmanifest` staat in `PUBLIC_PATHS` van `src/proxy.ts`.
- **Ingelogd op `/login`:** de proxy stuurt je door naar `next` of `/`, met de (eventueel net ververste)
  sessiecookies mee.
