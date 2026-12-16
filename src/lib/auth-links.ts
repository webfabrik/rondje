/** Alleen interne paden als doel na inloggen (geen open redirect). */
export function safeNext(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}

/** Link naar /auth/confirm voor een token uit auth.admin.generateLink. */
export function confirmLink(origin: string, tokenHash: string, type: "invite" | "magiclink" | "recovery", next = "/welkom") {
  const u = new URL("/auth/confirm", origin);
  u.searchParams.set("token_hash", tokenHash);
  u.searchParams.set("type", type);
  u.searchParams.set("next", next);
  return u.toString();
}
