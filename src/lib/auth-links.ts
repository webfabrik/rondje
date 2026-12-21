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
  if (type === "invite" || type === "signup") {
    return {
      title: "Je bent uitgenodigd",
      text: "Druk op de knop om je account te activeren. Een wachtwoord is niet nodig.",
      button: "Account activeren",
    };
  }
  return {
    title: "Inloggen bij Rondje",
    text: "Druk op de knop om in te loggen op dit apparaat.",
    button: "Inloggen",
  };
}
