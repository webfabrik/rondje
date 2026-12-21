import { Suspense } from "react";
import type { Metadata } from "next";
import { APP_TAGLINE } from "@/config";
import { Logo } from "@/components/nav/Logo";
import { LoginForm } from "@/components/auth/LoginForm";
import { faultText } from "@/lib/auth-errors";
import { safeNext } from "@/lib/auth-links";
import { googleLoginEnabled } from "@/lib/auth-providers";

export const metadata: Metadata = { title: "Inloggen" };

/** Inloggen. Nieuwe accounts komen er alleen via een uitnodiging van een admin. */
export default function LoginPage(props: PageProps<"/login">) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_top,var(--color-brand-100),transparent_60%)] px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <Logo size="lg" />
          <p className="text-sm text-zinc-500">{APP_TAGLINE}</p>
        </div>
        <Suspense fallback={<div className="card h-72" />}>
          <Form searchParams={props.searchParams} />
        </Suspense>
        <p className="mt-6 text-center text-xs text-zinc-500">
          Rondje is alleen op uitnodiging. Vraag de beheerder om een uitnodiging.
        </p>
      </div>
    </div>
  );
}

async function Form({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return <LoginForm next={safeNext(one(sp.next))} notice={faultText(one(sp.fout))} google={await googleLoginEnabled()} />;
}
