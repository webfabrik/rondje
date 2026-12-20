"use client";

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";

/**
 * Zoekveld met een Filters-knop ernaast; de knop klapt het filterpaneel uit. Het paneel blijft open
 * terwijl je filters aan- en uitzet (de links verversen alleen de lijst, dit component blijft staan).
 */
export function FilterPanel({
  search,
  activeCount,
  children,
}: {
  search: React.ReactNode;
  activeCount: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="flex items-stretch gap-2">
        <div className="min-w-0 flex-1">{search}</div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="filterpaneel"
          onClick={() => setOpen((o) => !o)}
          className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-semibold ring-1 transition ring-inset ${
            open ? "bg-zinc-900 text-white ring-zinc-900" : "bg-white text-zinc-800 ring-zinc-200 hover:bg-zinc-50"
          }`}
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          Filters
          {activeCount > 0 && (
            <span
              className={`grid min-w-5 place-items-center rounded-full px-1.5 text-xs leading-5 tabular-nums ${
                open ? "bg-white text-zinc-900" : "bg-brand-400 text-zinc-900"
              }`}
            >
              {activeCount}
              <span className="sr-only"> actief</span>
            </span>
          )}
        </button>
      </div>
      {open && (
        <div id="filterpaneel" className="card flex flex-col gap-4 p-4">
          {children}
        </div>
      )}
    </>
  );
}
