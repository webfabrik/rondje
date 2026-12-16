import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, LifeBuoy, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getConnections, highestHeartRate } from "@/lib/api";
import { displayName, getMyProfile } from "@/lib/profile-api";
import { GarminKeyForm } from "@/components/GarminKeyForm";
import { HeartRateForm, PasswordForm, ProfileForm } from "@/components/settings/ProfileForm";
import { SignOutButton } from "@/components/nav/SignOutButton";
import { Loading, PageHeader } from "@/components/ui/PageHeader";
import { dateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Instellingen" };

export default function SettingsPage() {
  return (
    <div className="flex flex-col">
      <PageHeader title="Instellingen" />
      <Suspense fallback={<Loading />}>
        <Settings />
      </Suspense>
    </div>
  );
}

function Section({ id, title, desc, children }: { id: string; title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="card scroll-mt-20 p-5 md:p-6">
      <h2 className="section-title">{title}</h2>
      {desc && <p className="mt-0.5 text-sm text-zinc-500">{desc}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

async function Settings() {
  const db = await createClient();
  const [profile, connections, estimatedMax] = await Promise.all([getMyProfile(db), getConnections(db), highestHeartRate(db)]);
  if (!profile) return null;
  const garmin = connections.find((c) => c.provider_id === "garmin");
  const name = displayName(profile);

  return (
    <div className="flex flex-col gap-4">
      <div className="card flex items-center gap-4 p-5">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-zinc-900 text-xl font-bold text-white uppercase">
          {name.slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-lg font-bold">{name}</div>
          <div className="truncate text-sm text-zinc-500">
            {profile.email} · {profile.role === "admin" ? "Admin" : "Lid"}
          </div>
        </div>
      </div>

      {profile.role === "admin" && (
        <Link href="/beheer" className="card card-hover flex items-center gap-3 p-4 md:hidden">
          <ShieldCheck className="size-5 text-brand-600" />
          <span className="flex-1 font-semibold">Beheer</span>
          <ChevronRight className="size-4 text-zinc-400" />
        </Link>
      )}

      <Link href="/help" className="card card-hover flex items-center gap-3 p-4 md:hidden">
        <LifeBuoy className="size-5 text-brand-600" />
        <span className="flex-1 font-semibold">Help</span>
        <ChevronRight className="size-4 text-zinc-400" />
      </Link>

      <Section id="profiel" title="Profiel" desc="Je naam en hoe afstanden en hoogtes worden getoond.">
        <ProfileForm profile={profile} />
      </Section>

      <Section id="hartslag" title="Hartslag en zones" desc="Voor de zones op je activiteiten.">
        <HeartRateForm profile={profile} estimatedMax={estimatedMax} />
      </Section>

      <Section id="koppelingen" title="Koppelingen" desc="Bronnen waar je activiteiten vandaan komen.">
        <div className="flex items-start gap-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-zinc-900 text-xs font-bold text-white">G</span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">Garmin Connect</span>
              {garmin ? (
                <span className={`chip ${garmin.status === "error" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>
                  {garmin.status === "error" ? "Probleem" : "Gekoppeld"}
                </span>
              ) : (
                <span className="chip">Niet gekoppeld</span>
              )}
            </div>
            <p className="mt-1 text-sm text-zinc-600">
              {garmin
                ? garmin.status === "error"
                  ? `Probleem: ${garmin.last_error}`
                  : garmin.last_synced_at
                    ? `Laatst opgehaald: ${dateTime(garmin.last_synced_at)}. Elk uur automatisch.`
                    : "Wordt binnen het uur voor het eerst opgehaald."
                : "Koppel met je persoonlijke Garmin API-sleutel."}
            </p>
            <details className="mt-3 text-sm" open={!garmin}>
              <summary className="cursor-pointer font-medium text-brand-700">
                {garmin ? "Sleutel vervangen of koppeling verwijderen" : "Zo koppel je Garmin"}
              </summary>
              <ol className="mt-3 list-decimal space-y-1 pl-5 text-zinc-700">
                <li>
                  Open{" "}
                  <a
                    className="font-medium text-brand-700 underline"
                    href="https://connect.garmin.com/app/settings/personalApiToken"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Garmin Connect → Instellingen → Personal API
                  </a>
                  .
                </li>
                <li>Klik op Create, kies als geldigheid 1 jaar en kopieer de sleutel (je ziet hem maar één keer).</li>
                <li>Plak hem hieronder. Hij wordt versleuteld opgeslagen en is daarna niet meer zichtbaar.</li>
              </ol>
              <GarminKeyForm connectionId={garmin?.id ?? null} />
            </details>
          </div>
        </div>
        <p className="mt-5 text-xs text-zinc-500">
          Hoe vaak er gesynchroniseerd wordt, de limieten en wat je bij een fout doet:{" "}
          <Link href="/help/garmin" className="font-medium text-brand-700 underline">
            help over Garmin
          </Link>
          . Later komen hier meer bronnen bij (Wahoo, Polar, Coros, …).
        </p>
      </Section>

      <Section id="account" title="Account">
        <PasswordForm />
        <div className="mt-6 border-t border-zinc-100 pt-5">
          <SignOutButton />
        </div>
      </Section>
    </div>
  );
}
