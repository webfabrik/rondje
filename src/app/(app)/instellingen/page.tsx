import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getConnections, getEnabledProviders, highestHeartRate } from "@/lib/api";
import { displayName, getMyProfile } from "@/lib/profile-api";
import { GarminKeyForm } from "@/components/GarminKeyForm";
import { GarminBackfillButton } from "@/components/GarminBackfill";
import { OAuthSection } from "@/components/settings/OAuthSection";
import { OAUTH_SOURCES } from "@/lib/oauth-connect";
import { backfillText } from "@/lib/backfill";
import { HeartRateForm, PasswordForm, ProfileForm } from "@/components/settings/ProfileForm";
import { MySharesList, ShareSettingsForm } from "@/components/settings/ShareSettingsForm";
import { listMyShares } from "@/lib/share-api";
import { SignOutButton } from "@/components/nav/SignOutButton";
import { Loading, PageHeader } from "@/components/ui/PageHeader";
import { dateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Instellingen" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function SettingsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="flex flex-col">
      <PageHeader title="Instellingen" />
      <Suspense fallback={<Loading />}>
        <Settings searchParams={searchParams} />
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

async function Settings({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams;
  const db = await createClient();
  const [profile, connections, estimatedMax, shares, providers] = await Promise.all([
    getMyProfile(db),
    getConnections(db),
    highestHeartRate(db),
    listMyShares(db).catch(() => []),
    getEnabledProviders(db).catch(() => [] as string[]),
  ]);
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

      <Section id="profiel" title="Profiel" desc="Je naam en hoe afstanden en hoogtes worden getoond.">
        <ProfileForm profile={profile} />
      </Section>

      <Section id="hartslag" title="Hartslag en zones" desc="Voor de zones op je activiteiten.">
        <HeartRateForm profile={profile} estimatedMax={estimatedMax} />
      </Section>

      <Section id="delen" title="Delen" desc="Wat anderen zien als je een activiteit deelt met een link.">
        <ShareSettingsForm profile={profile} />
        <div className="mt-6 border-t border-zinc-100 pt-5">
          <h3 className="mb-1 text-sm font-semibold">Gedeelde activiteiten</h3>
          <MySharesList shares={shares} />
        </div>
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
                    ? `Laatst opgehaald: ${dateTime(garmin.last_synced_at)}. Automatisch elke 10 minuten.`
                    : "Wordt binnen 10 minuten voor het eerst opgehaald."
                : "Koppel met je persoonlijke Garmin API-sleutel."}
            </p>
            {garmin && (
              <div className="mt-4 rounded-xl border border-zinc-200/70 bg-zinc-50/60 p-4">
                <div className="text-sm font-semibold">Volledige geschiedenis</div>
                <p className="mt-0.5 mb-3 text-sm text-zinc-600">
                  {backfillText({ status: garmin.backfill_status, before: garmin.backfill_before, count: garmin.backfill_count })}
                </p>
                <GarminBackfillButton
                  info={{ status: garmin.backfill_status, before: garmin.backfill_before, count: garmin.backfill_count }}
                />
              </div>
            )}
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
        {OAUTH_SOURCES.map((source) => {
          const connection = connections.find((c) => c.provider_id === source.id) ?? null;
          const result = query[source.id];
          if (!connection && !providers.includes(source.id)) return null;
          return (
            <OAuthSection
              key={source.id}
              source={source}
              connection={connection}
              result={typeof result === "string" ? result : null}
            />
          );
        })}
        <p className="mt-5 text-xs text-zinc-500">
          Hoe vaak er gesynchroniseerd wordt, de limieten en wat je bij een fout doet:{" "}
          <Link href="/help/garmin" className="font-medium text-brand-700 underline">
            help over Garmin
          </Link>
          . Later komen hier meer bronnen bij (Suunto, Coros, …).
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
