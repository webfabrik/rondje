import { Suspense, cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Download } from "lucide-react";
import { createPublicClient } from "@/lib/supabase/public";
import { getSharedActivity, sharedAsDetail } from "@/lib/share-api";
import { isShareToken } from "@/lib/share";
import { buildSummary, buildView } from "@/lib/activity-view";
import { SPORT_LABEL, dateLong, km, paceOrSpeed } from "@/lib/format";
import { APP_NAME } from "@/config";
import { SportIcon } from "@/components/ui/SportIcon";
import { Loading } from "@/components/ui/PageHeader";
import { ActivityAnalysis } from "@/components/activity/ActivityAnalysis";
import { DetailStats, HeadlineStats, Zones, subSport } from "@/components/activity/ActivityStats";

/** Eén keer ophalen per verzoek (pagina en metadata). */
const load = cache(async (token: string) => {
  await connection();
  if (!isShareToken(token)) return null;
  return getSharedActivity(createPublicClient(), token);
});

export async function generateMetadata(props: PageProps<"/deel/[token]">): Promise<Metadata> {
  const { token } = await props.params;
  const s = await load(token);
  if (!s) return { title: "Link niet gevonden", robots: { index: false } };
  const a = s.activity;
  const sport = SPORT_LABEL[a.sport] ?? "Activiteit";
  const title = a.name ?? sport;
  const parts = [
    a.distance_m ? km(a.distance_m, s.units) : null,
    s.fields.includes("speed") ? paceOrSpeed(a.sport, a.distance_m, a.moving_time_s ?? a.elapsed_time_s, s.units) : null,
  ].filter((p) => p && p !== "–");
  const description = `${s.owner_name ?? "Iemand"} · ${sport}${parts.length ? ` · ${parts.join(" · ")}` : ""}`;
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title: `${title} · ${APP_NAME}`, description, type: "article", siteName: APP_NAME, locale: "nl_NL" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default function SharedActivityPage(props: PageProps<"/deel/[token]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Shared params={props.params} />
    </Suspense>
  );
}

async function Shared({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const s = await load(token);
  if (!s) notFound();
  const a = sharedAsDetail(s);
  const f = new Set(s.fields);
  const st = s.streams;
  const sum = buildSummary(a, st, { maxHr: s.max_heart_rate, zoneBounds: s.hr_zones });
  // Snelheid is uit afstand en tijd te berekenen; niet tonen als de eigenaar die niet deelt.
  if (!f.has("speed")) Object.assign(sum, { avgSpeed: null, maxSpeed: null });
  let view = st?.time_s?.length ? buildView(a, st, s.units) : null;
  if (view) {
    view = {
      ...view,
      series: f.has("charts") ? view.series : [],
      splits: f.has("splits") ? view.splits : [],
      efforts: f.has("splits") ? view.efforts : [],
    };
  }
  const hasMap = view?.coords.some((c) => c != null) ?? false;
  const showAnalysis = view && (hasMap || view.series.length || view.splits.length || view.efforts.length);
  const who = s.owner_name ?? "Iemand";
  const date = f.has("start_time")
    ? dateLong(a.start_time)
    : new Date(a.start_time).toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Amsterdam" });

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <SportIcon sport={a.sport} size="lg" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-brand-700">{who}</p>
            <h1 className="page-title truncate">{a.name ?? SPORT_LABEL[a.sport]}</h1>
            <p className="mt-0.5 text-sm text-zinc-500 first-letter:uppercase">{date}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="chip">{SPORT_LABEL[a.sport]}</span>
              {a.sub_sport && <span className="chip">{subSport(a.sub_sport)}</span>}
            </div>
          </div>
        </div>
        <a href={`/deel/${s.token}/kaartje?formaat=vierkant`} download="rondje.png" className="btn btn-secondary">
          <Download className="size-4" /> Kaartje
        </a>
      </div>

      <HeadlineStats a={a} sum={sum} units={s.units} />
      <DetailStats a={a} sum={sum} units={s.units} />
      {showAnalysis && <ActivityAnalysis view={view!} showMap={hasMap} />}
      {sum.zones && f.has("heart_rate") && <Zones sum={sum} editable={false} />}

      <p className="text-center text-sm text-zinc-500">
        Ook je ritten en runs bijhouden?{" "}
        <Link href="/login" className="font-medium text-brand-700 underline">
          {APP_NAME}
        </Link>{" "}
        is alleen op uitnodiging.
      </p>
    </div>
  );
}
