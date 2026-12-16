"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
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
  if (error) return { error: "Inloggen mislukt. Controleer je e-mailadres en wachtwoord." };
  redirect(safeNext(String(form.get("next") ?? "")));
}
