import { notFound, redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { finishOAuthConnect } from "@/lib/api";
import { connectResultCode, oauthSource } from "@/lib/oauth-connect";

// Terug van de bron (Polar, Wahoo) na het geven of weigeren van toestemming. De Edge Function controleert of de
// state bij de ingelogde gebruiker hoort en wisselt de code in; hier komt nooit een token langs.
export async function GET(request: NextRequest, { params }: { params: Promise<{ bron: string }> }) {
  const source = oauthSource((await params).bron);
  if (!source) notFound();
  const query = request.nextUrl.searchParams;
  const code = query.get("code");
  const state = query.get("state");
  let result: string;
  if (query.has("error")) result = "geweigerd";
  else if (!code || !state) result = "mislukt";
  else {
    const db = await createClient();
    result = connectResultCode(await finishOAuthConnect(db, source.id, code, state).catch(() => "mislukt"));
  }
  redirect(`/instellingen?${source.id}=${result}#koppelingen`);
}
