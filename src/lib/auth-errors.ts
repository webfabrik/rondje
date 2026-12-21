/**
 * Foutmeldingen bij inloggen in gewoon Nederlands. Supabase geeft een code mee (auth-js `ErrorCode`);
 * de Engelse tekst tonen we nooit aan de gebruiker.
 */
type AuthErrorLike = { code?: string; status?: number; name?: string; message?: string };

const TE_VAAK = "Je hebt het te vaak geprobeerd. Wacht een paar minuten en probeer het opnieuw.";
const GEEN_VERBINDING = "Rondje kan de inlogserver niet bereiken. Controleer je verbinding en probeer het opnieuw.";
const GEBLOKKEERD = "Je account is geblokkeerd. Neem contact op met de beheerder.";

function isUnreachable(e: AuthErrorLike): boolean {
  return e.name === "AuthRetryableFetchError" || (e.status !== undefined && e.status >= 500);
}

/** Inloggen met e-mailadres en wachtwoord. */
export function loginErrorText(e: AuthErrorLike): string {
  if (e.code === "over_request_rate_limit" || e.status === 429) return TE_VAAK;
  if (e.code === "user_banned") return GEBLOKKEERD;
  if (e.code === "email_not_confirmed") return "Je account is nog niet geactiveerd. Log in met een link in je mail.";
  if (isUnreachable(e)) return GEEN_VERBINDING;
  return "Inloggen mislukt. Controleer je e-mailadres en wachtwoord.";
}

/**
 * Inlogmail aanvragen. `null` = doen alsof de mail verstuurd is. Dat geldt ook voor een adres zonder uitnodiging:
 * anders kan iedereen op de inlogpagina uitzoeken wie er bij Rondje zit.
 */
export function mailErrorText(e: AuthErrorLike): string | null {
  // De trigger auth_users_invite_only weigert een adres zonder uitnodiging; Supabase geeft alleen deze tekst door.
  if (e.message?.includes("Database error saving new user")) return null;
  if (e.code === "signup_disabled" || e.code === "otp_disabled") return null;
  if (e.code === "over_email_send_rate_limit" || e.code === "over_request_rate_limit" || e.status === 429) {
    return "Er is net al een mail verstuurd. Kijk in je mailbox, of wacht een minuut en probeer het opnieuw.";
  }
  if (e.code === "email_address_invalid" || e.code === "validation_failed") return "Dit e-mailadres klopt niet.";
  if (e.name === "AuthRetryableFetchError") return GEEN_VERBINDING;
  return "De mail kon niet worden verstuurd. Probeer het later opnieuw, of vraag de beheerder om een inloglink.";
}

/** Code uit de mail invullen. */
export function codeErrorText(e: AuthErrorLike): string {
  if (e.code === "over_request_rate_limit" || e.status === 429) return TE_VAAK;
  if (e.code === "user_banned") return GEBLOKKEERD;
  if (isUnreachable(e)) return GEEN_VERBINDING;
  return "Deze code klopt niet of is verlopen. Gebruik de code uit de nieuwste mail.";
}
