import Link from "next/link";
import { Logo } from "@/components/nav/Logo";
import { APP_TAGLINE } from "@/config";

/** Openbare pagina's (deellinks): geen app-schil en geen login nodig. */
export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-zinc-200/70 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 md:px-6">
          <Logo />
          <span className="hidden text-sm text-zinc-500 sm:inline">{APP_TAGLINE}</span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 md:px-6 md:py-8">{children}</main>
      <footer className="px-4 py-6 text-center text-xs text-zinc-500">
        Gedeeld via Rondje · alleen op uitnodiging ·{" "}
        <Link href="/login" className="font-medium text-brand-700 underline">
          Inloggen
        </Link>
      </footer>
    </div>
  );
}
