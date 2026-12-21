/** Sleutel in `user_metadata` die zegt dat iemand de eerste stappen op /welkom heeft afgerond of overgeslagen. */
export const SETUP_DONE = "setup_done";

/**
 * Moet deze gebruiker nog langs /welkom? Accounts van vóór deze stap hebben het kenmerk niet; die herkennen we
 * aan een naam of een koppeling.
 */
export function needsSetup(u: {
  metadata: Record<string, unknown> | null | undefined;
  displayName: string | null | undefined;
  connections: number;
}): boolean {
  return u.metadata?.[SETUP_DONE] !== true && !u.displayName?.trim() && u.connections === 0;
}

/** Code uit de mail zoals mensen hem plakken ("123 456") → alleen cijfers; null als het geen code kan zijn. */
export function cleanCode(input: string): string | null {
  const digits = input.replace(/[\s-]/g, "");
  return /^\d{6,10}$/.test(digits) ? digits : null;
}
