// Bronnen die je koppelt door bij de bron in te loggen (OAuth2). Elke bron heeft een Edge Function `<id>-sync`,
// een terugkeeradres /koppelen/<id> en een helppagina /help/<id>.

export interface OAuthSource {
  id: "polar" | "wahoo";
  label: string;
  /** Naam in de kop bij Instellingen. */
  title: string;
  /** Wat er na het koppelen gebeurt. */
  connected: string;
  /** Uitleg zolang de bron niet gekoppeld is. */
  intro: string;
  /** Hoe vaak we kijken, achter "Laatst opgehaald: …". */
  schedule: string;
  /** Kun je bij het ontkoppelen ook meteen alles van deze bron wissen? */
  canWipe: boolean;
}

export const OAUTH_SOURCES: OAuthSource[] = [
  {
    id: "polar",
    label: "Polar",
    title: "Polar Flow",
    connected: "Nieuwe trainingen komen vanaf nu vanzelf binnen.",
    intro: "Log in bij Polar en geef toestemming. Polar geeft alleen trainingen van ná het koppelen door.",
    schedule: "Automatisch elke 15 minuten.",
    canWipe: false,
  },
  {
    id: "wahoo",
    label: "Wahoo",
    title: "Wahoo",
    connected: "Je eerdere ritten komen de komende uren binnen, nieuwe ritten vanzelf.",
    intro: "Log in bij Wahoo en geef toestemming. Ook je eerdere ritten komen mee.",
    schedule: "Nieuwe ritten meldt Wahoo zelf; daarnaast kijken we elke 6 uur.",
    canWipe: true,
  },
];

export function oauthSource(id: string): OAuthSource | undefined {
  return OAUTH_SOURCES.find((s) => s.id === id);
}

type Outcome = { text: string; ok: boolean };

/** Uitkomst van het koppelen, zoals die in de URL van Instellingen staat (bv. ?polar=gekoppeld). */
const MESSAGES: Record<string, (s: OAuthSource) => Outcome> = {
  gekoppeld: (s) => ({ text: `${s.label} is gekoppeld. ${s.connected}`, ok: true }),
  geweigerd: (s) => ({ text: `Je hebt ${s.label} geen toestemming gegeven, dus er is niets gekoppeld.`, ok: false }),
  verlopen: () => ({ text: "Het koppelen duurde te lang of was al afgerond. Probeer het opnieuw.", ok: false }),
  bezet: (s) => ({ text: `Dit ${s.label}-account is al gekoppeld aan een ander Rondje-account.`, ok: false }),
  niet_ingesteld: (s) => ({ text: `${s.label} staat nog niet aan in Rondje. Vraag de beheerder.`, ok: false }),
  mislukt: (s) => ({ text: `Koppelen met ${s.label} is niet gelukt. Probeer het later opnieuw.`, ok: false }),
};

/** Foutcode van de Edge Function (null = gelukt) naar een code die we kennen. */
export function connectResultCode(error: string | null): string {
  if (error === null) return "gekoppeld";
  return Object.hasOwn(MESSAGES, error) && error !== "gekoppeld" ? error : "mislukt";
}

export function connectMessage(source: OAuthSource, code: string | null | undefined): Outcome | null {
  return code && Object.hasOwn(MESSAGES, code) ? MESSAGES[code](source) : null;
}
