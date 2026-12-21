import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/nav/Logo";
import { SetupFlow } from "@/components/settings/SetupFlow";
import { getConnections } from "@/lib/api";
import { getMyProfile } from "@/lib/profile-api";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Welkom" };

/** Eerste keer ingelogd: bron koppelen en optionele gegevens. Een wachtwoord is niet nodig. */
export default function WelcomePage() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_top,var(--color-brand-100),transparent_60%)] px-4 py-8">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo size="lg" />
        </div>
        <Suspense fallback={<div className="card h-80" />}>
          <Setup />
        </Suspense>
      </div>
    </div>
  );
}

async function Setup() {
  const db = await createClient();
  const [profile, connections] = await Promise.all([getMyProfile(db), getConnections(db)]);
  if (!profile) redirect("/login");
  return <SetupFlow profileId={profile.id} garminConnected={connections.some((c) => c.provider_id === "garmin")} />;
}
