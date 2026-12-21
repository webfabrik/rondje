import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { callbackFault } from "@/lib/auth-errors";
import { safeNext } from "@/lib/auth-links";

// Terug van Google (via=google) of uit een e-mail (wachtwoord vergeten): code inwisselen voor een sessie.
// redirect() stuurt een relatief adres, zodat je altijd op dezelfde host blijft als waar de sessiecookie staat.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const fault = callbackFault(params);
  if (fault) redirect(`/login?fout=${fault}`);
  const code = params.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) redirect(`/login?fout=${params.get("via") === "google" ? "google" : "link"}`);
  }
  redirect(safeNext(params.get("next")));
}
