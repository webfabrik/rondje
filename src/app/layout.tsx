import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { APP_NAME, APP_TAGLINE } from "@/config";

export const metadata: Metadata = {
  title: APP_NAME,
  description: APP_TAGLINE,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="nl" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-zinc-50 text-zinc-900">
        <header className="border-b border-zinc-200 bg-white">
          <nav className="mx-auto flex max-w-4xl items-center gap-6 px-4 py-3">
            <Link href="/" className="font-semibold text-orange-600">
              {APP_NAME}
            </Link>
            <Link href="/" className="text-sm text-zinc-600 hover:text-zinc-900">
              Activiteiten
            </Link>
            <Link href="/routes" className="text-sm text-zinc-600 hover:text-zinc-900">
              Routes
            </Link>
            <Link href="/routes/plannen" className="text-sm text-zinc-600 hover:text-zinc-900">
              Route plannen
            </Link>
            <Link href="/trainingsplan" className="text-sm text-zinc-600 hover:text-zinc-900">
              Trainingsplan
            </Link>
            <Link href="/instellingen" className="text-sm text-zinc-600 hover:text-zinc-900">
              Koppelingen
            </Link>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
