import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { listRoutes } from "@/lib/api";
import { Loading, PageHeader } from "@/components/ui/PageHeader";
import { ManualActivityForm } from "@/components/activity/ManualActivityForm";

export const metadata: Metadata = { title: "Activiteit toevoegen" };

export default function NewActivityPage(props: PageProps<"/activiteit/nieuw">) {
  return (
    <Suspense fallback={<Loading />}>
      <NewActivity searchParams={props.searchParams} />
    </Suspense>
  );
}

/** ?route=<id>: terug uit de routebouwer met een net getekende route. */
async function NewActivity({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const route = Array.isArray(sp.route) ? sp.route[0] : sp.route;
  const db = await createClient();
  const routes = await listRoutes(db).catch(() => []);
  // Pas na createClient() (await io()) de tijd lezen. Standaard: vandaag, nu afgerond op het kwartier (NL-tijd).
  const now = new Date();
  now.setMinutes(Math.floor(now.getMinutes() / 15) * 15);
  const nl = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam", ...o }).format(now);
  const today = nl({ year: "numeric", month: "2-digit", day: "2-digit" });
  const time = nl({ hour: "2-digit", minute: "2-digit", hour12: false });

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col">
      <Link href="/" className="inline-flex items-center gap-1 text-sm font-medium text-zinc-500 hover:text-zinc-900">
        <ChevronLeft className="size-4" /> Activiteiten
      </Link>
      <div className="mt-3">
        <PageHeader title="Activiteit toevoegen" subtitle="Voor alles wat je horloge niet heeft vastgelegd, zoals een les in de sportschool." />
      </div>
      <ManualActivityForm
        routes={routes.map((r) => ({ id: r.id, name: r.name, distance_m: r.distance_m, elevation_gain_m: r.elevation_gain_m }))}
        initialRouteId={route && /^[0-9a-f-]{36}$/i.test(route) ? route : null}
        today={today}
        time={time}
      />
    </div>
  );
}
