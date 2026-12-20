import Link from "next/link";
import { EyeOff, Flag, Gauge, MapPin, Repeat, Route, Search, Star, Trophy, Award, X } from "lucide-react";
import type { Sport } from "@/lib/connectors/types";
import { SPORT_LABEL } from "@/lib/format";
import {
  LABELS,
  LABEL_TEXT,
  LABEL_TITLE,
  activeFilterCount,
  cycleKm,
  cycleLabel,
  cycleSport,
  distanceBuckets,
  distanceLabel,
  filterHref,
  filterParams,
  isFiltered,
  kmState,
  labelState,
  sportState,
  speedFilterLabel,
  type ActivityFilter,
  type ChipState,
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

function chipClass(state: ChipState | boolean) {
  const look =
    state === "zonder"
      ? "bg-red-50 text-red-800 line-through decoration-red-400 ring-red-200 hover:bg-red-100"
      : state
        ? "bg-zinc-900 text-white ring-zinc-900"
        : "bg-white text-zinc-700 ring-zinc-200 hover:bg-zinc-50";
  return `inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium whitespace-nowrap ring-1 transition ring-inset ${look}`;
}

/** Toegankelijke stand van een knop + uitleg wat de volgende tik doet. */
function chipProps(state: ChipState, name: string) {
  return {
    className: chipClass(state),
    "aria-current": state === "alleen" ? ("true" as const) : undefined,
    "aria-label": state === "zonder" ? `${name} (verborgen)` : undefined,
    title:
      state === null
        ? `Alleen ${name.toLowerCase()} tonen`
        : state === "alleen"
          ? `Tik nog eens om ${name.toLowerCase()} juist te verbergen`
          : "Tik nog eens om dit filter uit te zetten",
  };
}

/** Oogje met streep bij een verborgen keuze. */
const Hidden = ({ state }: { state: ChipState }) =>
  state === "zonder" ? <EyeOff className="size-3.5 no-underline" aria-hidden="true" /> : null;

/**
 * Filters boven de lijst. Alles staat in de URL (deelbaar, terug-knop werkt) en het zijn gewone links,
 * dus er is geen JavaScript nodig. Zoeken is een GET-formulier dat de andere filters meestuurt.
 */
export function FilterBar({ filter, total }: { filter: ActivityFilter; total: number }) {
  const hidden = [...filterParams({ ...filter, q: undefined }).entries()];
  const buckets = distanceBuckets(filter.sport);
  const hasSpeed = filter.minKmh !== undefined || filter.maxKmh !== undefined;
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
  const activeCount = activeFilterCount(filter);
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
            href={filterHref({
              ...filter,
              sport: undefined,
              notSport: undefined,
              minKm: undefined,
              maxKm: undefined,
              notMinKm: undefined,
              notMaxKm: undefined,
              minKmh: undefined,
              maxKmh: undefined,
            })}
            className={chipClass(!filter.sport && !filter.notSport)}
            aria-current={!filter.sport && !filter.notSport ? "true" : undefined}
          >
            Alles
          </Link>
          {SPORTS.map((s) => {
            const state = sportState(filter, s);
            return (
              <Link key={s} href={filterHref(cycleSport(filter, s))} {...chipProps(state, SPORT_LABEL[s])}>
                <Hidden state={state} />
                {SPORT_LABEL[s]}
              </Link>
            );
          })}
        </div>

        <div role="group" aria-labelledby="filter-afstand">
          <h3 id="filter-afstand" className="mb-2 text-sm font-semibold text-zinc-500">
            Afstand
          </h3>
          <div className="flex flex-wrap gap-2">
            {buckets.map(([min, max]) => {
              const state = kmState(filter, [min, max]);
              const label = distanceLabel(min, max);
              return (
                <Link key={`${min}-${max}`} href={filterHref(cycleKm(filter, [min, max]))} {...chipProps(state, label)}>
                  <Hidden state={state} />
                  {label}
                </Link>
              );
            })}
          </div>
        </div>

        <div role="group" aria-labelledby="filter-labels">
          <h3 id="filter-labels" className="mb-2 text-sm font-semibold text-zinc-500">
            Labels
          </h3>
          <div className="flex flex-wrap gap-2">
            {LABELS.map((l) => {
              const st = labelState(filter, l);
              const Icon = st === "zonder" ? EyeOff : ICON[l];
              const props = chipProps(st, LABEL_TEXT[l]);
              return (
                <Link key={l} href={filterHref(cycleLabel(filter, l))} {...props} title={`${LABEL_TITLE[l]}. ${props.title}`}>
                  <Icon className="size-3.5" aria-hidden="true" /> {LABEL_TEXT[l]}
                </Link>
              );
            })}
          </div>
        </div>
        <p className="text-xs text-zinc-500">Tik één keer om alleen die te zien, nog een keer om ze juist te verbergen.</p>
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
          <Link href="/" className="inline-flex items-center gap-0.5 font-semibold text-brand-700 hover:text-brand-700">
            <X className="size-3.5" aria-hidden="true" /> Wis filters
          </Link>
        </p>
      )}
    </section>
  );
}
