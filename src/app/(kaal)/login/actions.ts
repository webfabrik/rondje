"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SITE_URL } from "@/config";
import { createClient } from "@/lib/supabase/server";
import { cleanCode } from "@/lib/account-setup";
import { afterLogin } from "@/lib/after-login";
import { codeErrorText, loginErrorText, mailErrorText } from "@/lib/auth-errors";
import { safeNext } from "@/lib/auth-links";

export type LoginState = { error: string | null };
/** `sent` telt de verstuurde mails, zodat het formulier "opnieuw verstuurd" kan tonen. */
export type MailState = LoginState & { email: string | null; sent: number };

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

/**
 * Stuur een mail met een inloglink en een code (zie supabase/templates/inloggen.html).
 * Bestaat het account nog niet, dan maakt Supabase het aan; de uitnodigingstrigger weigert onbekende adressen.
 */
export async function requestLoginMail(prev: MailState, form: FormData): Promise<MailState> {
  const email = field(form, "email").toLowerCase();
  if (!email) return { ...prev, error: "Vul je e-mailadres in." };
  const origin = (await headers()).get("origin") ?? SITE_URL;
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${origin}/auth/callback` },
  });
  const text = error && mailErrorText(error);
  if (text) return { ...prev, error: text };
  return { error: null, email, sent: prev.sent + 1 };
}

/** De code uit de mail. Werkt ook als de mail op een ander apparaat of in een andere browser opent. */
export async function loginWithCode(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = field(form, "email");
  const token = cleanCode(field(form, "code"));
  if (!email || !token) return { error: "Vul de cijfers uit de mail in." };
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) return { error: codeErrorText(error) };
  redirect(await afterLogin(supabase, safeNext(field(form, "next"))));
}

/**
 * Inloggen met wachtwoord, voor wie er een heeft ingesteld. Als Server Action worden de sessiecookies in
 * hetzelfde antwoord gezet als de redirect, en werkt het formulier ook als JavaScript nog niet geladen is.
 */
export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = field(form, "email");
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Vul je e-mailadres en wachtwoord in." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: loginErrorText(error) };
  redirect(await afterLogin(supabase, safeNext(field(form, "next"))));
}
