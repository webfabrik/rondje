import { createClient } from "@supabase/supabase-js";

/**
 * Supabase-client zonder sessie, voor openbare pagina's en afbeeldingen (deellinks).
 * Gebruikt alleen de publishable key; de database bepaalt wat anon mag zien.
 */
export function createPublicClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
