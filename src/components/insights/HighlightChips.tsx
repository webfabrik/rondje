import { Award, Medal, Mountain, MoveHorizontal } from "lucide-react";
import type { HighlightChip } from "@/lib/insights";

const TONE: Record<HighlightChip["tone"], string> = {
  gold: "bg-amber-50 text-amber-800 ring-amber-200",
  silver: "bg-zinc-100 text-zinc-700 ring-zinc-200",
  info: "bg-sky-50 text-sky-800 ring-sky-200",
};

/** Labels als "PR 5 km" of "Langste rit" bij een activiteit. */
export function HighlightChips({ chips }: { chips: HighlightChip[] }) {
  if (!chips.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Highlights">
      {chips.map((c) => {
        const Icon = c.label.startsWith("PR")
          ? Award
          : c.label.startsWith("Langste")
            ? MoveHorizontal
            : c.label.startsWith("Meeste")
              ? Mountain
              : Medal;
        return (
          <li
            key={c.label}
            title={c.title}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${TONE[c.tone]}`}
          >
            <Icon className="size-3" aria-hidden="true" />
            <span>{c.label}</span>
            <span className="sr-only">: {c.title}</span>
          </li>
        );
      })}
    </ul>
  );
}
