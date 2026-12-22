import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ChevronRight, LifeBuoy, Link2, MapPinned, Settings, ShieldCheck, type LucideIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getConnections, type Connection } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { canSyncNow, sourceLabel, SYNC_SOURCES } from "@/lib/sync-sources";
import { SyncButton } from "@/components/SyncButton";
import { displayName, getMyProfile } from "@/lib/profile-api";
import { SignOutButton } from "@/components/nav/SignOutButton";
import { Loading, PageHeader } from "@/components/ui/PageHeader";

export const metadata: Metadata = { title: "Jij" };

/**
 * "Jij": verzamelpagina achter de vierde tab op mobiel. Alles wat geen eigen tab heeft
 * (trainingsplan, instellingen, help, beheer) staat hier. Op desktop staat het ook in de zijbalk.
 */
export default function YouPage() {
  return (
    <div className="flex flex-col">
      <PageHeader title="Jij" />
      <Suspense fallback={<Loading />}>
        <You />
      </Suspense>
    </div>
  );
}

function Row({ href, icon: Icon, title, desc }: { href: string; icon: LucideIcon; title: string; desc: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-zinc-50">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
        <Icon className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block truncate text-sm text-zinc-500">{desc}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-zinc-400" />
    </Link>
  );
}

async function You() {
  const db = await createClient();
  const [profile, connections] = await Promise.all([getMyProfile(db), getConnections(db).catch(() => [] as Connection[])]);
  if (!profile) return null;
  const name = displayName(profile);
  return (
    <div className="flex flex-col gap-4">
      <Link href="/instellingen" className="card card-hover flex items-center gap-4 p-5">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-zinc-900 text-xl font-bold text-white uppercase">
          {name.slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-lg font-bold">{name}</div>
          <div className="truncate text-sm text-zinc-500">
            {profile.email} · {profile.role === "admin" ? "Admin" : "Lid"}
          </div>
        </div>
        <ChevronRight className="size-4 shrink-0 text-zinc-400" />
      </Link>

      <Sources connections={connections} />

      <nav aria-label="Jij" className="card divide-y divide-zinc-100 overflow-hidden">
        <Row href="/trainingsplan" icon={CalendarDays} title="Trainingsplan" desc="Je plan richting een doel" />
        <Row href="/routes/plannen" icon={MapPinned} title="Route plannen" desc="Nieuwe route op de kaart" />
        <Row href="/instellingen" icon={Settings} title="Instellingen" desc="Profiel, eenheden, hartslag, koppelingen" />
        <Row href="/help" icon={LifeBuoy} title="Help" desc="Hoe Rondje werkt" />
        {profile.role === "admin" && <Row href="/beheer" icon={ShieldCheck} title="Beheer" desc="Leden uitnodigen en beheren" />}
      </nav>

      <SignOutButton />
    </div>
  );
}

/** Gekoppelde bronnen met de laatste stand en "Nu ophalen". Klaar voor meer bronnen dan Garmin. */
function Sources({ connections }: { connections: Connection[] }) {
  const syncable = connections.some((c) => canSyncNow(c.provider_id));
  return (
    <section aria-labelledby="bronnen" className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <h2 id="bronnen" className="section-title">
          Synchroniseren
        </h2>
        <Link href="/instellingen#koppelingen" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
          Koppelingen
        </Link>
      </div>
      {connections.length === 0 ? (
        <p className="flex items-center gap-2 px-4 py-4 text-sm text-zinc-500">
          <Link2 className="size-4" aria-hidden="true" /> Nog geen bron gekoppeld.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-100">
          {connections.map((c) => (
            <li key={c.id} className="px-4 py-3 text-sm">
              <div className="font-semibold">{sourceLabel(c.provider_id)}</div>
              {!canSyncNow(c.provider_id) ? (
                <div className="text-zinc-500">Eenmalig geïmporteerd, wordt niet bijgewerkt</div>
              ) : c.last_error ? (
                <div className="text-red-700">Mislukt: {c.last_error}</div>
              ) : (
                <div className="text-zinc-500">
                  {c.last_synced_at ? `Opgehaald ${dateTime(c.last_synced_at)}` : "Nog niet opgehaald"}
                  {SYNC_SOURCES[c.provider_id]?.schedule && ` · ${SYNC_SOURCES[c.provider_id].schedule}`}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {syncable && (
        <div className="border-t border-zinc-100 px-4 py-3">
          <SyncButton />
        </div>
      )}
    </section>
  );
}
