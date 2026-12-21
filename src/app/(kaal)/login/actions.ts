"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SITE_URL } from "@/config";
import { createClient } from "@/lib/supabase/server";
import { loginErrorText } from "@/lib/auth-errors";
import { safeNext } from "@/lib/auth-links";

export type LoginState = { error: string | null };

/**
 * Inloggen als Server Action. De sessiecookies worden zo in hetzelfde antwoord gezet als de
 * redirect, en het formulier werkt ook als JavaScript nog niet geladen is (eerste klik).
 */
export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Vul je e-mailadres en wachtwoord in." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: loginErrorText(error) };
  redirect(safeNext(String(form.get("next") ?? "")));
}

/**
 * Naar Google. Supabase stuurt daarna terug naar /auth/callback; dat adres moet in Supabase bij
 * Redirect URLs staan. De PKCE-cookie wordt hier gezet, dus terugkomen werkt alleen in dezelfde browser.
 */
export async function loginWithGoogle(form: FormData): Promise<void> {
  const origin = (await headers()).get("origin") ?? SITE_URL;
  const callback = new URL("/auth/callback", origin);
  callback.searchParams.set("via", "google");
  callback.searchParams.set("next", safeNext(String(form.get("next") ?? "")));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    // Altijd laten kiezen: de uitnodiging hoort bij één adres, en veel mensen hebben meer Google-accounts.
    options: { redirectTo: callback.toString(), queryParams: { prompt: "select_account" } },
  });
  redirect(error || !data.url ? "/login?fout=google" : data.url);
}
