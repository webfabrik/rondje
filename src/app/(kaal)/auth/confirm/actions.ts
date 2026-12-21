"use server";
import { redirect } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { afterLogin } from "@/lib/after-login";
import { LINK_TYPES, safeNext } from "@/lib/auth-links";

export type ConfirmState = { error: string | null };

/**
 * Eenmalige link (uitnodiging, inlog- of herstellink) pas verzilveren als de gebruiker op de knop drukt.
 * Een GET verbruikt het token niet meer: linkvoorbeelden in WhatsApp, iMessage of mailscanners
 * openen de link ook, en maakten hem zo ongeldig voordat de ontvanger zelf klikte.
 */
export async function redeemLink(_prev: ConfirmState, form: FormData): Promise<ConfirmState> {
  const tokenHash = String(form.get("token_hash") ?? "");
  const type = String(form.get("type") ?? "");
  if (!tokenHash || !LINK_TYPES.includes(type as (typeof LINK_TYPES)[number])) {
    return { error: "Deze link is niet compleet. Vraag de beheerder om een nieuwe link." };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type as EmailOtpType });
  if (error) {
    return {
      error:
        "Deze link is verlopen of al gebruikt. Vraag op de inlogpagina een nieuwe aan.",
    };
  }
  redirect(await afterLogin(supabase, safeNext(String(form.get("next") ?? ""))));
}
