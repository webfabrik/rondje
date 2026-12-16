import { Suspense } from "react";
import Link from "next/link";
import { MapPinned } from "lucide-react";
import { Logo } from "./Logo";
import { NavList, NavListStatic } from "./NavList";
import { AccountNav } from "./AccountNav";

/**
 * Vaste app-schil: zijbalk op desktop, kopbalk + tabbalk onderin op mobiel.
 * Pagina's zonder schil (login, welkom) zetten een element met class "rondje-bare" neer.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <aside className="app-chrome fixed inset-y-0 left-0 z-30 hidden w-[var(--sidebar-w)] flex-col border-r border-zinc-200/70 bg-white px-3 py-5 md:flex">
        <div className="px-2 pb-6">
          <Logo />
        </div>
        <nav className="flex flex-col gap-0.5" aria-label="Hoofdmenu">
          <Suspense fallback={<NavListStatic set="main" variant="sidebar" />}>
            <NavList set="main" variant="sidebar" />
          </Suspense>
        </nav>
        <nav className="mt-auto flex flex-col gap-0.5" aria-label="Account">
          <AccountNav />
        </nav>
      </aside>

      <header className="app-chrome sticky top-0 z-30 flex h-[var(--nav-h)] items-center justify-between border-b border-zinc-200/70 bg-white/85 px-4 backdrop-blur-lg md:hidden">
        <Logo />
        <Link href="/routes/plannen" className="btn btn-ghost btn-sm" aria-label="Route plannen">
          <MapPinned className="size-5" />
        </Link>
      </header>

      <div className="app-frame min-h-dvh pb-[var(--tabbar-h)] md:pl-[var(--sidebar-w)]">
        <main className="mx-auto w-full max-w-5xl px-4 py-5 md:px-8 md:py-8">{children}</main>
      </div>

      <nav
        aria-label="Tabbalk"
        className="app-chrome fixed inset-x-0 bottom-0 z-30 flex h-[var(--tabbar-h)] border-t border-zinc-200/70 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden"
      >
        <Suspense fallback={<NavListStatic set="tabs" variant="tabbar" />}>
          <NavList set="tabs" variant="tabbar" />
        </Suspense>
      </nav>
    </>
  );
}
