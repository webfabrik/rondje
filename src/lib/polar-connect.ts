/** Uitkomst van het koppelen met Polar, zoals die in de URL van Instellingen staat (?polar=…). */
const MESSAGES: Record<string, { text: string; ok: boolean }> = {
  gekoppeld: { text: "Polar is gekoppeld. Nieuwe trainingen komen vanaf nu vanzelf binnen.", ok: true },
  geweigerd: { text: "Je hebt Polar geen toestemming gegeven, dus er is niets gekoppeld.", ok: false },
  verlopen: { text: "Het koppelen duurde te lang of was al afgerond. Probeer het opnieuw.", ok: false },
  bezet: { text: "Dit Polar-account is al gekoppeld aan een ander Rondje-account.", ok: false },
  niet_ingesteld: { text: "Polar staat nog niet aan in Rondje. Vraag de beheerder.", ok: false },
  mislukt: { text: "Koppelen met Polar is niet gelukt. Probeer het later opnieuw.", ok: false },
};

/** Foutcode van de Edge Function (null = gelukt) naar een code die we kennen. */
export function polarResultCode(error: string | null): string {
  if (error === null) return "gekoppeld";
  return error in MESSAGES && error !== "gekoppeld" ? error : "mislukt";
}

export function polarMessage(code: string | null | undefined): { text: string; ok: boolean } | null {
  return code && Object.hasOwn(MESSAGES, code) ? MESSAGES[code] : null;
}
