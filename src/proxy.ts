import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/auth-links";

// /deel/<token>: openbare deellinks van activiteiten (zie docs/adr/0018-openbare-deellinks.md).
// /manifest.webmanifest: de browser haalt het app-manifest op zonder sessiecookies.
const PUBLIC_PATHS = ["/login", "/auth", "/deel/", "/manifest.webmanifest"];

export async function proxy(request: NextRequest) {
  // Bevestigingslinks uit e-mails kunnen op elke pagina met ?code= landen.
  const code = request.nextUrl.searchParams.get("code");
  // /koppelen/<bron> krijgt zijn eigen ?code= van de bron (bv. Polar); die is niet van Supabase.
  const ownCode = ["/auth/callback", "/koppelen/"].some((p) => request.nextUrl.pathname.startsWith(p));
  if (code && !ownCode) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    return NextResponse.redirect(url);
  }
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );
  const { data } = await supabase.auth.getClaims();
  const isPublic = PUBLIC_PATHS.some((p) => request.nextUrl.pathname.startsWith(p));
  if (!data?.claims && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    // Na inloggen terug naar waar je heen wilde (alleen bij gewone paginabezoeken).
    const target = request.nextUrl.pathname + request.nextUrl.search;
    if (target !== "/" && request.method === "GET") url.searchParams.set("next", target);
    return NextResponse.redirect(url);
  }
  // Al ingelogd (sessie net eventueel ververst)? Dan niet nog eens het inlogscherm tonen,
  // bv. als de app op je telefoon op /login opent. Cookies uit de verversing gaan mee.
  if (data?.claims && request.nextUrl.pathname === "/login" && request.method === "GET") {
    const url = new URL(safeNext(request.nextUrl.searchParams.get("next")), request.url);
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mjs|js|css|ico|txt)$).*)"],
};
