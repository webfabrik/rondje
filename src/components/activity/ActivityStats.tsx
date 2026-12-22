// Statistieken van een activiteit: kopcijfers, details en hartslagzones.
// Gedeeld door de activiteitpagina en de openbare deelpagina (/deel/[token]).
import Link from "next/link";
import type { ActivityDetail } from "@/lib/api";
import type { ActivitySummary } from "@/lib/activity-view";
import { distanceUnit, distanceValue, duration, durationShort, elevation, pace, speed, usesPace, type Units } from "@/lib/format";

/** Nederlandse namen voor de bekendste subsporten (Garmin-waarden en handmatige soorten). */
const SUB_SPORT_LABEL: Record<string, string> = {
  treadmill_running: "Loopband",
  street_running: "Straat",
  trail_running: "Trail",
  road_biking: "Racefiets",
  gravel_cycling: "Gravel",
  gravelCycling: "Gravel",
  mountain_biking: "Mountainbike",
  indoor_cycling: "Binnen fietsen",
  cyclocross: "Veldrijden",
  recumbent: "Ligfiets",
  track_cycling: "Baan",
  e_biking: "E-bike",
  hand_cycling: "Handbike",
  track_running: "Atletiekbaan",
  open_water: "Open water",
  lap_swimming: "Zwembad",
  strengthTraining: "Krachttraining",
  cardioTraining: "Cardio",
  elliptical: "Crosstrainer",
  indoorRowing: "Roeien binnen",
  yoga: "Yoga",
  workout: "Training",
};

export function subSport(v: string) {
  if (SUB_SPORT_LABEL[v]) return SUB_SPORT_LABEL[v];
  const t = v.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function HeadlineStats({ a, sum, units }: { a: ActivityDetail; sum: ActivitySummary; units: Units }) {
  const hasDist = (a.distance_m ?? 0) > 0;
  const isPace = usesPace(a.sport);
  const tiles: [string, string, string?][] = [];
  if (hasDist) tiles.push(["Afstand", distanceValue(a.distance_m!, units), distanceUnit(units)]);
  tiles.push(["Beweegtijd", duration(sum.movingTime ?? a.elapsed_time_s)]);
  if (hasDist && sum.avgSpeed) {
    const v = isPace ? pace(sum.avgSpeed, units) : speed(sum.avgSpeed, units);
    const [num, ...unit] = v.split(" ");
    tiles.push([isPace ? "Gem. tempo" : "Gem. snelheid", num, unit.join(" ")]);
  }
  if (sum.gain != null && sum.gain > 0) {
    const [num, unit] = elevation(sum.gain, units).split(" ");
    tiles.push(["Stijging", num, unit]);
  } else if (sum.avgHr) tiles.push(["Gem. hartslag", String(sum.avgHr), "bpm"]);
  return (
    <section className="card grid grid-cols-2 divide-zinc-100 sm:grid-cols-4 sm:divide-x">
      {tiles.map(([label, value, unit]) => (
        <div key={label} className="px-4 py-4 md:px-5">
          <div className="stat-label">{label}</div>
          <div className="mt-1 text-2xl font-bold tracking-tight tabular-nums md:text-3xl">
            {value}
            {unit && <span className="ml-1 text-base font-semibold text-zinc-400">{unit}</span>}
          </div>
        </div>
      ))}
    </section>
  );
}

export function DetailStats({ a, sum, units }: { a: ActivityDetail; sum: ActivitySummary; units: Units }) {
  const isPace = usesPace(a.sport);
  const items: [string, string | null][] = [
    ["Verstreken tijd", a.elapsed_time_s ? durationShort(a.elapsed_time_s) : null],
    [isPace ? "Snelste tempo" : "Max. snelheid", sum.maxSpeed ? (isPace ? pace(sum.maxSpeed, units) : speed(sum.maxSpeed, units)) : null],
    ["Gem. hartslag", sum.avgHr ? `${sum.avgHr} bpm` : null],
    ["Max. hartslag", sum.maxHr ? `${sum.maxHr} bpm` : null],
    ["Daling", sum.loss ? elevation(sum.loss, units) : null],
    ["Hoogste punt", sum.maxAltitude != null ? elevation(sum.maxAltitude, units) : null],
    ["Cadans", sum.avgCadence ? `${sum.avgCadence} ${a.sport === "run" ? "spm" : "rpm"}` : null],
    ["Gem. vermogen", sum.avgPower ? `${sum.avgPower} W` : null],
    ["Normalized Power", sum.np ? `${sum.np} W` : null],
    ["Max. vermogen", sum.maxPower ? `${sum.maxPower} W` : null],
    ["Calorieën", a.calories ? `${a.calories.toLocaleString("nl-NL")} kcal` : null],
    ["Temperatuur", sum.avgTemp != null ? `${Math.round(sum.avgTemp)} °C` : null],
  ];
  const shown = items.filter((i): i is [string, string] => i[1] != null);
  if (!shown.length) return null;
  return (
    <section className="card grid grid-cols-2 gap-x-4 gap-y-4 p-4 sm:grid-cols-3 md:p-5 lg:grid-cols-6">
      {shown.map(([k, v]) => (
        <div key={k}>
          <div className="text-xs text-zinc-500">{k}</div>
          <div className="mt-0.5 font-semibold tabular-nums">{v}</div>
        </div>
      ))}
    </section>
  );
}

export function Zones({ sum, editable = true }: { sum: ActivitySummary; editable?: boolean }) {
  const zones = sum.zones!;
  return (
    <section className="card p-4 md:p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title">Hartslagzones</h2>
        {editable ? (
          <Link href="/instellingen#hartslag" className="text-xs text-zinc-500 hover:text-zinc-900">
            Op basis van max. {sum.zonesMaxHr} bpm · aanpassen
          </Link>
        ) : (
          <span className="text-xs text-zinc-500">Op basis van max. {sum.zonesMaxHr} bpm</span>
        )}
      </div>
      <div className="mb-5 flex h-3 overflow-hidden rounded-full bg-zinc-100">
        {zones.map((z) => (
          <div key={z.zone} style={{ width: `${z.pct * 100}%`, background: `var(--color-zone-${z.zone})` }} />
        ))}
      </div>
      <ul className="flex flex-col gap-2.5">
        {[...zones].reverse().map((z) => (
          <li key={z.zone} className="grid grid-cols-[5.5rem_1fr_4rem_3rem] items-center gap-3 text-sm sm:grid-cols-[9rem_1fr_5rem_3rem]">
            <span className="flex items-center gap-2">
              <span className="grid size-6 place-items-center rounded-md text-[11px] font-bold text-white" style={{ background: `var(--color-zone-${z.zone})` }}>
                Z{z.zone}
              </span>
              <span className="hidden text-zinc-700 sm:inline">{z.name}</span>
            </span>
            <div className="h-2 rounded-full bg-zinc-100">
              <div className="h-2 rounded-full" style={{ width: `${Math.max(z.pct * 100, z.seconds ? 1 : 0)}%`, background: `var(--color-zone-${z.zone})` }} />
            </div>
            <span className="text-right text-zinc-500 tabular-nums">
              {z.max == null ? `>${z.min}` : z.zone === 1 ? `<${z.max}` : `${z.min}–${z.max}`}
            </span>
            <span className="text-right font-semibold tabular-nums">{Math.round(z.pct * 100)}%</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
