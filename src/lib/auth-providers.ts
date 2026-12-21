import { cacheLife } from "next/cache";

/**
 * Staat inloggen met Google aan in Supabase? De openbare instellingen van Supabase Auth zijn de bron, zodat de
 * knop vanzelf verschijnt (en verdwijnt) als je de provider daar aan- of uitzet; er is geen aparte schakelaar.
 */
async function fetchGoogleEnabled(): Promise<boolean> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
    signal: AbortSignal.timeout(2000),
  });
  if (!res.ok) throw new Error(`auth-instellingen: ${res.status}`);
  const settings: { external?: { google?: boolean } } = await res.json();
  return settings.external?.google === true;
}

/** Onbereikbaar? Dan geen Google-knop: inloggen met wachtwoord moet altijd blijven werken. */
export async function googleLoginEnabled(): Promise<boolean> {
  try {
    return await fetchGoogleEnabled();
  } catch {
    return false;
  }
}
