/** Alleen interne paden als doel na inloggen (geen open redirect). */
export function safeNext(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}

/** Soorten eenmalige links die /auth/confirm accepteert. */
export const LINK_TYPES = ["invite", "magiclink", "recovery", "email", "signup"] as const;
export type LinkType = (typeof LINK_TYPES)[number];

/** Tekst op de bevestigingspagina per soort link. */
export function linkCopy(type: string | null | undefined): { title: string; text: string; button: string } {
  if (type === "recovery") {
    return {
      title: "Nieuw wachtwoord kiezen",
      text: "Druk op de knop om verder te gaan. Daarna kies je een nieuw wachtwoord.",
      button: "Verder naar nieuw wachtwoord",
    };
  }
  if (type === "invite" || type === "signup") {
    return {
      title: "Je bent uitgenodigd",
      text: "Druk op de knop om je account te activeren. Daarna kies je je naam en een wachtwoord.",
      button: "Account activeren",
    };
  }
  return {
    title: "Inloggen bij Rondje",
    text: "Druk op de knop om in te loggen. Daarna kun je een (nieuw) wachtwoord kiezen.",
    button: "Inloggen",
  };
}
