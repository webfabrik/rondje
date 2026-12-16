import type { Metadata } from "next";
import { Logo } from "@/components/nav/Logo";
import { WelcomeForm } from "@/components/settings/WelcomeForm";

export const metadata: Metadata = { title: "Welkom" };

/** Na een uitnodigings- of resetlink: naam en wachtwoord instellen. */
export default function WelcomePage() {
  return (
    <div className="rondje-bare flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_top,var(--color-brand-100),transparent_60%)] px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo size="lg" />
        </div>
        <div className="card p-6">
          <h1 className="text-lg font-bold tracking-tight">Welkom bij Rondje</h1>
          <p className="mb-5 text-sm text-zinc-500">Kies je naam en een wachtwoord, dan ben je klaar.</p>
          <WelcomeForm />
        </div>
      </div>
    </div>
  );
}
