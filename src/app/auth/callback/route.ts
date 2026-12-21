import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { afterLogin } from "@/lib/after-login";
import { safeNext } from "@/lib/auth-links";

// Terugval voor maillinks met ?code= (standaardmails van Supabase): code inwisselen voor een sessie.
// Onze eigen mails gaan naar /auth/confirm, dat ook in een andere browser werkt.
// redirect() stuurt een relatief adres, zodat je altijd op dezelfde host blijft als waar de sessiecookie staat.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const next = safeNext(params.get("next"));
  if (params.has("error") || params.has("error_code")) redirect("/login?fout=link");
  if (!code) redirect(next);
  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) redirect("/login?fout=link");
  redirect(await afterLogin(supabase, next));
}
