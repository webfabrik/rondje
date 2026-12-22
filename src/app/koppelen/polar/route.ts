import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { finishPolarConnect } from "@/lib/api";
import { polarResultCode } from "@/lib/polar-connect";

// Terug van Polar na het geven (of weigeren) van toestemming. De Edge Function controleert of de state bij de
// ingelogde gebruiker hoort en wisselt de code in; hier komt nooit een token langs.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const state = params.get("state");
  let result: string;
  if (params.has("error")) result = "geweigerd";
  else if (!code || !state) result = "mislukt";
  else {
    const db = await createClient();
    result = polarResultCode(await finishPolarConnect(db, code, state).catch(() => "mislukt"));
  }
  redirect(`/instellingen?polar=${result}#koppelingen`);
}
