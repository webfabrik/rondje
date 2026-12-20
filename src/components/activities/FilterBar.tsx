import Link from "next/link";
import { Flag, Gauge, MapPin, Repeat, Route, Search, Star, Trophy, Award, X } from "lucide-react";
import type { Sport } from "@/lib/connectors/types";
import { SPORT_LABEL } from "@/lib/format";
import {
  LABELS,
  LABEL_TEXT,
  LABEL_TITLE,
  distanceBuckets,
  distanceLabel,
  filterHref,
  filterParams,
  isFiltered,
  speedFilterLabel,
  toggleLabel,
  type ActivityFilter,
  type Label,
} from "@/lib/activity-filter";
import { FilterPanel } from "./FilterPanel";

const SPORTS: Sport[] = ["ride", "run", "swim", "walk", "hike", "other"];
const ICON: Record<Label, typeof Star> = {
  record: Award,
  wedstrijd: Trophy,
  evenement: Flag,
  favoriet: Star,
  route: Route,
  vaker: Repeat,
};

function chipClass(active: boolean) {
  return `inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium whitespace-nowrap ring-1 transition ring-inset ${
    active ? "bg-zinc-900 text-white ring-zinc-900" : "bg-white text-zinc-700 ring-zinc-200 hover:bg-zinc-50"
  }`;
}

/**
 * Filters boven de lijst. Alles staat in de URL (deelbaar, terug-knop werkt) en het zijn gewone links,
 * dus er is geen JavaScript nodig. Zoeken is een GET-formulier dat de andere filters meestuurt.
 */
export function FilterBar({ filter, total }: { filter: ActivityFilter; total: number }) {
  const hidden = [...filterParams({ ...filter, q: undefined }).entries()];
  const buckets = distanceBuckets(filter.sport);
  const hasSpeed = filter.minKmh !== undefined || filter.maxKmh !== undefined;
  const activeCount =
    (filter.sport ? 1 : 0) + (filter.minKm !== undefined || filter.maxKm !== undefined ? 1 : 0) + filter.labels.length;
  // Filters die je alleen vanuit Inzichten krijgt (snelheid, plek): als losse chips met een kruisje.
  const extra = [
    hasSpeed && {
      key: "snelheid",
      icon: Gauge,
      label: speedFilterLabel(filter.minKmh, filter.maxKmh, filter.sport),
      href: filterHref({ ...filter, minKmh: undefined, maxKmh: undefined }),
    },
    filter.near && {
      key: "plek",
      icon: MapPin,
      label: filter.place ? `Bij ${filter.place}` : "Bij deze plek",
      href: filterHref({ ...filter, near: undefined, place: undefined }),
    },
  ].filter((x): x is { key: string; icon: typeof Star; label: string; href: string } => !!x);
  const search = (
    <form action="/" className="relative" role="search">
      {hidden.map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
      <input
        type="search"
        name="q"
        defaultValue={filter.q ?? ""}
        placeholder="Zoek op naam"
        aria-label="Zoek op naam"
        className="input pl-10"
      />
    </form>
  );
  return (
    <section aria-label="Filters" className="flex flex-col gap-2.5">
      <FilterPanel search={search} activeCount={activeCount}>
        <div className="flex flex-wrap gap-2" aria-label="Sport" role="group">
          <Link
            href={filterHref({ ...filter, sport: undefined, minKm: undefined, maxKm: undefined, minKmh: undefined, maxKmh: undefined })}
            className={chipClass(!filter.sport)}
            aria-current={!filter.sport ? "true" : undefined}
          >
            Alles
          </Link>
          {SPORTS.map((s) => (
            <Link
              key={s}
              href={filterHref({ ...filter, sport: filter.sport === s ? undefined : s, minKm: undefined, maxKm: undefined, minKmh: undefined, maxKmh: undefined })}
              className={chipClass(filter.sport === s)}
              aria-current={filter.sport === s ? "true" : undefined}
            >
              {SPORT_LABEL[s]}
            </Link>
          ))}
        </div>

        <div role="group" aria-labelledby="filter-afstand">
          <h3 id="filter-afstand" className="mb-2 text-sm font-semibold text-zinc-500">
            Afstand
          </h3>
          <div className="flex flex-wrap gap-2">
            {buckets.map(([min, max]) => {
              const active =
                (filter.minKm ?? 0) === min && filter.maxKm === max && (filter.minKm !== undefined || filter.maxKm !== undefined);
              return (
                <Link
                  key={`${min}-${max}`}
                  href={filterHref(active ? { ...filter, minKm: undefined, maxKm: undefined } : { ...filter, minKm: min || undefined, maxKm: max })}
                  className={chipClass(active)}
                  aria-current={active ? "true" : undefined}
                >
                  {distanceLabel(min, max)}
                </Link>
              );
            })}
          </div>
        </div>

        <div role="group" aria-labelledby="filter-labels">
          <h3 id="filter-labels" className="mb-2 text-sm font-semibold text-zinc-500">
            Toon alleen
          </h3>
          <div className="flex flex-wrap gap-2">
            {LABELS.map((l) => {
              const Icon = ICON[l];
              const active = filter.labels.includes(l);
              return (
                <Link
                  key={l}
                  href={filterHref(toggleLabel(filter, l))}
                  className={chipClass(active)}
                  title={LABEL_TITLE[l]}
                  aria-current={active ? "true" : undefined}
                >
                  <Icon className="size-3.5" aria-hidden="true" /> {LABEL_TEXT[l]}
                </Link>
              );
            })}
          </div>
        </div>
      </FilterPanel>

      {extra.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Filters vanuit Inzichten">
          {extra.map(({ key, icon: Icon, label, href }) => (
            <Link key={key} href={href} className={chipClass(true)} title="Filter weghalen">
              <Icon className="size-3.5" aria-hidden="true" /> {label}
              <X className="size-3.5" aria-label="weghalen" />
            </Link>
          ))}
        </div>
      )}

      {isFiltered(filter) && (
        <p className="flex items-center gap-2 text-sm text-zinc-500">
          <span>
            {total} {total === 1 ? "activiteit" : "activiteiten"} gevonden
          </span>
          <Link href="/" className="inline-flex items-center gap-0.5 font-semibold text-brand-600 hover:text-brand-700">
            <X className="size-3.5" aria-hidden="true" /> Wis filters
          </Link>
        </p>
      )}
    </section>
  );
}
