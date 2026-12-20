import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Download, Repeat } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { courseCount, getActivity, getRoute, getStreams, highestHeartRate, rawFileUrl, routesForActivity } from "@/lib/api";
import { filterHref } from "@/lib/activity-filter";
import { ActivityLabels } from "@/components/activity/ActivityLabels";
import { getShareForActivity } from "@/lib/share-api";
import { shareSummary } from "@/lib/share";
import { getMyProfile } from "@/lib/profile-api";
import { buildSummary, buildView } from "@/lib/activity-view";
import { SPORT_LABEL, dateLong, providerLabel, type Units } from "@/lib/format";
import { SaveRouteButton } from "@/components/SaveRouteButton";
import { SportIcon } from "@/components/ui/SportIcon";
import { Loading } from "@/components/ui/PageHeader";
import { ActivityAnalysis } from "@/components/activity/ActivityAnalysis";
import { DetailStats, HeadlineStats, Zones, subSport } from "@/components/activity/ActivityStats";
import { ShareButton } from "@/components/activity/ShareButton";
import { DeleteActivityButton } from "@/components/activity/DeleteActivityButton";
import { RouteView } from "@/components/route-editor/RouteView";
import { isPlanProfile } from "@/lib/routing";

export default function ActivityPage(props: PageProps<"/activiteit/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Activity params={props.params} />
    </Suspense>
  );
}

async function Activity({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await createClient();
  const [a, s, profile, savedRoutes, share] = await Promise.all([
    getActivity(db, id),
    getStreams(db, id),
    getMyProfile(db),
    routesForActivity(db, id),
    getShareForActivity(db, id).catch(() => null),
  ]);
  if (!a) notFound();
  const units: Units = profile?.units ?? "metric";
  const maxHr = profile?.max_heart_rate ?? (await highestHeartRate(db));
  const repeats = a.route_group ? await courseCount(db, a.route_group).catch(() => 0) : 0;
  const fitUrl = a.raw_file_path ? await rawFileUrl(db, a.raw_file_path).catch(() => null) : null;
  const sum = buildSummary(a, s, { maxHr, zoneBounds: profile?.hr_zones ?? null });
  const view = s?.time_s?.length ? buildView(a, s, units) : null;
  const hasGps = view?.coords.some((c) => c != null) ?? false;
  // Zonder tijdreeksen (bv. handmatig toegevoegd) maar met een gekoppelde route: die route tonen.
  const route = !view && a.route_id ? await getRoute(db, a.route_id).catch(() => null) : null;
  const routeProfile = (route?.waypoints as { profile?: unknown } | null)?.profile;

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <div>
        <Link href="/" className="inline-flex items-center gap-1 text-sm font-medium text-zinc-500 hover:text-zinc-900">
          <ChevronLeft className="size-4" /> Activiteiten
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <SportIcon sport={a.sport} size="lg" />
            <div className="min-w-0">
              <h1 className="page-title truncate">{a.name ?? SPORT_LABEL[a.sport]}</h1>
              <p className="mt-0.5 text-sm text-zinc-500 first-letter:uppercase">{dateLong(a.start_time)}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="chip">{SPORT_LABEL[a.sport]}</span>
                {a.sub_sport && <span className="chip">{subSport(a.sub_sport)}</span>}
                <span className="chip">{providerLabel(a.provider_id)}</span>
                {repeats > 1 && a.route_group && (
                  <Link
                    href={filterHref({ labels: [], group: a.route_group })}
                    className="chip bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    title="Bekijk alle keren dat je dit rondje deed"
                  >
                    <Repeat className="size-3" aria-hidden="true" /> {repeats}× gedaan
                  </Link>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ActivityLabels activityId={a.id} favorite={a.favorite ?? false} eventType={a.event_type ?? null} />
            <ShareButton
              activityId={a.id}
              title={a.name ?? SPORT_LABEL[a.sport]}
              initialToken={share?.token ?? null}
              summary={shareSummary(profile?.share_fields)}
            />
            {hasGps && <SaveRouteButton activityId={a.id} defaultName={a.name ?? SPORT_LABEL[a.sport]} existing={savedRoutes} />}
            {fitUrl && (
              <a href={fitUrl} className="btn btn-ghost" title=".FIT-bestand downloaden">
                <Download className="size-4" /> .FIT
              </a>
            )}
          </div>
        </div>
      </div>

      <HeadlineStats a={a} sum={sum} units={units} />
      <DetailStats a={a} sum={sum} units={units} />

      {view && <ActivityAnalysis view={view} />}

      {route && (
        <section className="flex flex-col gap-2">
          <p className="section-title">Route</p>
          <RouteView
            coords={route.geojson.coordinates}
            elevations={route.elevation_m}
            saved={route.waypoints}
            profile={isPlanProfile(routeProfile) ? routeProfile : a.sport === "ride" ? "road" : "run"}
          />
        </section>
      )}

      {a.note && (
        <section className="card p-4 md:p-5">
          <p className="stat-label">Notitie</p>
          <p className="mt-1 whitespace-pre-line text-sm text-zinc-700">{a.note}</p>
        </section>
      )}

      {sum.zones && <Zones sum={sum} />}

      <div className="flex justify-end border-t border-zinc-200 pt-3">
        <DeleteActivityButton activityId={a.id} title={a.name ?? SPORT_LABEL[a.sport]} />
      </div>
    </div>
  );
}
