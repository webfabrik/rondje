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
  let result = "geweigerd";
  if (!query.has("error")) {
    const db = await createClient();
    // Geen eigen controle van code en state: dat doet alleen de Edge Function, ook als ze ontbreken.
    const error = await finishOAuthConnect(db, source.id, query.get("code") ?? "", query.get("state") ?? "").catch(() => "mislukt");
    result = connectResultCode(error);
  }
  redirect(`/instellingen?${source.id}=${result}#koppelingen`);
}
