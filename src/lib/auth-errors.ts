/**
 * Foutmeldingen bij inloggen in gewoon Nederlands. Supabase geeft een code mee (auth-js `ErrorCode`);
 * de Engelse tekst tonen we nooit aan de gebruiker.
 */
type AuthErrorLike = { code?: string; status?: number; name?: string };

const TE_VAAK = "Je hebt het te vaak geprobeerd. Wacht een paar minuten en probeer het opnieuw.";
const GEEN_VERBINDING = "Rondje kan de inlogserver niet bereiken. Controleer je verbinding en probeer het opnieuw.";

function isUnreachable(e: AuthErrorLike): boolean {
  return e.name === "AuthRetryableFetchError" || (e.status !== undefined && e.status >= 500);
}

/** Inloggen met e-mailadres en wachtwoord. */
export function loginErrorText(e: AuthErrorLike): string {
  if (e.code === "over_request_rate_limit" || e.status === 429) return TE_VAAK;
  if (e.code === "user_banned") return "Je account is geblokkeerd. Neem contact op met de beheerder.";
  if (e.code === "email_not_confirmed") {
    return "Je account is nog niet geactiveerd. Open je uitnodigingslink, of vraag de beheerder om een nieuwe.";
  }
  if (isUnreachable(e)) return GEEN_VERBINDING;
  return "Inloggen mislukt. Controleer je e-mailadres en wachtwoord.";
}

/** Resetlink aanvragen. */
export function resetErrorText(e: AuthErrorLike): string {
  if (e.code === "over_email_send_rate_limit" || e.code === "over_request_rate_limit" || e.status === 429) {
    return "Er zijn net te veel mails verstuurd. Wacht een uur, of vraag de beheerder om een inloglink.";
  }
  if (e.code === "email_address_not_authorized") {
    return "Rondje kan nog geen mail naar dit adres sturen. Vraag de beheerder om een inloglink.";
  }
  if (isUnreachable(e)) return GEEN_VERBINDING;
  return "Versturen mislukt. Probeer het later opnieuw, of vraag de beheerder om een inloglink.";
}

/** Soorten fouten die /auth/callback als `?fout=` aan /login meegeeft. */
export type LoginFault = "link" | "google" | "geannuleerd" | "uitnodiging" | "geblokkeerd";

/** Vertaalt de foutparameters waarmee Supabase terugkomt op /auth/callback. */
export function callbackFault(params: URLSearchParams): LoginFault | null {
  const error = params.get("error");
  const code = params.get("error_code");
  if (!error && !code) return null;
  if (params.get("via") !== "google") return "link";
  if (code === "user_banned") return "geblokkeerd";
  if (code === "signup_disabled") return "uitnodiging";
  // De trigger auth_users_invite_only weigert een adres zonder uitnodiging; Supabase geeft alleen deze tekst door.
  if (params.get("error_description")?.includes("Database error saving new user")) return "uitnodiging";
  if (error === "access_denied") return "geannuleerd";
  return "google";
}

/** Melding op /login bij `?fout=`; onbekende waarden geven niets. */
export function faultText(fault: string | null | undefined): string | null {
  switch (fault) {
    case "link":
      return "Die link is verlopen of al gebruikt. Log in of vraag een nieuwe link aan.";
    case "google":
      return "Inloggen met Google is mislukt. Probeer het opnieuw, of gebruik je wachtwoord.";
    case "geannuleerd":
      return "Inloggen met Google is geannuleerd.";
    case "uitnodiging":
      return "Dit Google-adres heeft geen uitnodiging. Kies het adres waarop je bent uitgenodigd, of vraag de beheerder om een uitnodiging.";
    case "geblokkeerd":
      return "Je account is geblokkeerd. Neem contact op met de beheerder.";
    default:
      return null;
  }
}
