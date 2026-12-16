import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { APP_TAGLINE } from "@/config";
import { Logo } from "@/components/nav/Logo";
import { ConfirmLinkForm } from "@/components/auth/ConfirmLinkForm";
import { LINK_TYPES, safeNext } from "@/lib/auth-links";

export const metadata: Metadata = { title: "Account activeren", robots: { index: false, follow: false } };

/**
 * Landingspagina van een eenmalige link (/auth/confirm?token_hash=…&type=invite|magiclink|recovery).
 * Bewust géén verificatie bij het openen: een linkvoorbeeld (WhatsApp) of mailscanner zou het token
 * dan opmaken. Het token wordt pas verzilverd als de gebruiker op de knop drukt (Server Action).
 */
export default function ConfirmPage(props: PageProps<"/auth/confirm">) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_top,var(--color-brand-100),transparent_60%)] px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <Logo size="lg" />
          <p className="text-sm text-zinc-500">{APP_TAGLINE}</p>
        </div>
        <Suspense fallback={<div className="card h-48" />}>
          <Confirm searchParams={props.searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Confirm({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const tokenHash = one(sp.token_hash);
  const type = one(sp.type);
  if (!tokenHash || !type || !LINK_TYPES.includes(type as (typeof LINK_TYPES)[number])) {
    return (
      <div className="card p-6">
        <h1 className="text-lg font-bold tracking-tight">Link niet compleet</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Deze link mist een stukje. Kopieer de hele link opnieuw, of vraag de beheerder om een nieuwe.
        </p>
        <Link href="/login" className="btn btn-secondary mt-5 w-full">
          Naar inloggen
        </Link>
      </div>
    );
  }
  return <ConfirmLinkForm tokenHash={tokenHash} type={type} next={safeNext(one(sp.next), "/welkom")} />;
}
