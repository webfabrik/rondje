import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";

export async function createClient() {
  const cookieStore = await cookies();
  // Supabase (getSession) en onze pagina's lezen Date.now()/new Date(). Bij het
  // prerenderen van de App Shell (partialPrefetching, ook met sessiecookies) mag dat niet:
  // Next gooit dan "unstable value Date.now()". io() schort daar op, zodat alles
  // wat de database raakt pas bij het echte verzoek draait (binnen de <Suspense>).
  await io();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try {
            toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // In Server Components mag je geen cookies zetten; de proxy ververst de sessie.
          }
        },
      },
    },
  );
}
