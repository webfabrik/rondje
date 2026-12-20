import { Bike, Footprints, Mountain, PersonStanding, Timer, Waves, type LucideIcon } from "lucide-react";
import type { Sport } from "@/lib/connectors/types";
import { SPORT_LABEL } from "@/lib/format";

const ICONS: Record<Sport, LucideIcon> = {
  run: Footprints,
  ride: Bike,
  walk: PersonStanding,
  hike: Mountain,
  swim: Waves,
  other: Timer,
};
const TINT: Record<Sport, string> = {
  run: "bg-brand-50 text-brand-700",
  ride: "bg-sky-50 text-sky-600",
  walk: "bg-emerald-50 text-emerald-600",
  hike: "bg-lime-50 text-lime-700",
  swim: "bg-cyan-50 text-cyan-600",
  other: "bg-violet-50 text-violet-600",
};

/** Sporticoon in een gekleurd vlak. */
export function SportIcon({ sport, size = "md" }: { sport: Sport; size?: "xs" | "sm" | "md" | "lg" }) {
  const Icon = ICONS[sport] ?? Timer;
  const box =
    size === "lg"
      ? "size-12 rounded-2xl"
      : size === "sm"
        ? "size-8 rounded-lg"
        : size === "xs"
          ? "size-6 rounded-md ring-2 ring-white"
          : "size-10 rounded-xl";
  const icon = size === "lg" ? "size-6" : size === "sm" ? "size-4" : size === "xs" ? "size-3.5" : "size-5";
  return (
    <span className={`grid shrink-0 place-items-center ${box} ${TINT[sport] ?? TINT.other}`} title={SPORT_LABEL[sport]}>
      <Icon className={icon} strokeWidth={2} />
    </span>
  );
}
