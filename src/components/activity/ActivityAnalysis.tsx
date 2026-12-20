"use client";
import { useState } from "react";
import { Trophy, X } from "lucide-react";
import type { ActivityView, ViewEffort, ViewSplit } from "@/lib/activity-view";
import { duration, elevation, pace, speed, usesPace } from "@/lib/format";
import { ActivityMap } from "./ActivityMap";
import { StreamChart } from "./StreamChart";
import { formatX } from "./format-value";

/** Kaart, grafieken, splits en beste prestaties, allemaal aan elkaar gekoppeld. */
export function ActivityAnalysis({ view, showMap = true }: { view: ActivityView; showMap?: boolean }) {
  const [hoverPos, setHoverPos] = useState<number | null>(null);
  const [pinned, setPinned] = useState<{ key: string; range: [number, number]; label: string } | null>(null);
  const [preview, setPreview] = useState<[number, number] | null>(null);
  const highlight = preview ?? pinned?.range ?? null;

  const toggle = (key: string, range: [number, number], label: string) =>
    setPinned((p) => (p?.key === key ? null : { key, range, label }));

  return (
    <div className="flex flex-col gap-4">
      {showMap && (
        <section className="card relative overflow-hidden p-1.5">
          <ActivityMap coords={view.coords} hoverPos={hoverPos} highlight={highlight} />
          {pinned && (
            <button
              onClick={() => setPinned(null)}
              className="btn btn-secondary btn-sm absolute top-4 left-4 z-10 shadow-md"
              aria-label="Markering wissen"
            >
              {pinned.label} <X className="size-3.5" />
            </button>
          )}
        </section>
      )}

      {view.series.length > 0 && (
        <section className="card p-4 md:p-5">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="section-title">Analyse</h2>
            <span className="text-xs text-zinc-500 tabular-nums">
              {hoverPos != null ? formatX(view.x[hoverPos], view.xKind, view.units) : "Beweeg over de grafiek"}
            </span>
          </div>
          <div className="flex flex-col gap-4">
            {view.series.map((s) => (
              <StreamChart
                key={s.key}
                series={s}
                x={view.x}
                units={view.units}
                hoverPos={hoverPos}
                onHover={setHoverPos}
                highlight={highlight}
                compact={s.key === "temp" || s.key === "cadence"}
              />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-zinc-400 tabular-nums">
            <span>{formatX(view.x[0] ?? 0, view.xKind, view.units)}</span>
            <span>{formatX(view.x[view.x.length - 1] ?? 0, view.xKind, view.units)}</span>
          </div>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        {view.splits.length > 0 && (
          <Splits
            view={view}
            pinnedKey={pinned?.key}
            onPreview={setPreview}
            onToggle={(sp) =>
              toggle(`split-${sp.index}`, [sp.startPos, sp.endPos], `Split ${sp.index}`)
            }
          />
        )}
        {view.efforts.length > 0 && (
          <Efforts
            efforts={view.efforts}
            pinnedKey={pinned?.key}
            onPreview={setPreview}
            onToggle={(e) => e.startPos != null && toggle(`effort-${e.label}`, [e.startPos, e.endPos!], e.label)}
          />
        )}
      </div>
    </div>
  );
}

function Splits({
  view,
  pinnedKey,
  onPreview,
  onToggle,
}: {
  view: ActivityView;
  pinnedKey?: string;
  onPreview: (r: [number, number] | null) => void;
  onToggle: (s: ViewSplit) => void;
}) {
  const isPace = usesPace(view.sport);
  const speeds = view.splits.map((s) => s.speed_mps ?? 0);
  const fastest = Math.max(...speeds);
  const slowest = Math.min(...speeds.filter((v) => v > 0));
  const unitLen = view.splitLength / (view.units === "imperial" ? 1609.344 : 1000);
  const u = view.units === "imperial" ? "mi" : "km";
  const hasHr = view.splits.some((s) => s.avg_heart_rate != null);
  const hasPower = view.splits.some((s) => s.avg_power_w != null);
  return (
    <section className="card overflow-hidden lg:col-span-3">
      <div className="flex items-baseline justify-between px-4 pt-4 md:px-5">
        <h2 className="section-title">Splits</h2>
        <span className="text-xs text-zinc-500">
          per {unitLen.toLocaleString("nl-NL")} {u} · tik om op de kaart te tonen
        </span>
      </div>
      <table className="mt-2 w-full text-sm tabular-nums">
        <thead>
          <tr className="text-left text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
            <th className="py-2 pr-3 pl-4 font-semibold md:pl-5">{u}</th>
            <th className="py-2 pr-3 font-semibold">{isPace ? "Tempo" : "Snelheid"}</th>
            <th className="w-[30%] py-2" />
            <th className="py-2 pl-2 text-right font-semibold">Hoogte</th>
            {hasHr && <th className="py-2 pl-3 text-right font-semibold"><span className="sm:hidden">♥</span><span className="hidden sm:inline">Hartslag</span></th>}
            {hasPower && <th className="hidden py-2 text-right font-semibold sm:table-cell">Vermogen</th>}
            <th className="w-4 md:w-5" />
          </tr>
        </thead>
        <tbody>
          {view.splits.map((s) => {
            const v = s.speed_mps ?? 0;
            const width = fastest > 0 ? Math.max(8, (v / fastest) * 100) : 0;
            const tone = v === fastest ? "bg-brand-500" : v === slowest ? "bg-zinc-300" : "bg-sky-400";
            const label =
              Math.abs(s.distance_m - view.splitLength) < 1
                ? String(s.index * unitLen)
                : ((s.index - 1) * unitLen + s.distance_m / (view.units === "imperial" ? 1609.344 : 1000)).toLocaleString("nl-NL", {
                    maximumFractionDigits: 1,
                  });
            const on = pinnedKey === `split-${s.index}`;
            return (
              <tr
                key={s.index}
                onMouseEnter={() => onPreview([s.startPos, s.endPos])}
                onMouseLeave={() => onPreview(null)}
                onClick={() => onToggle(s)}
                className={`cursor-pointer border-t border-zinc-100 transition ${on ? "bg-brand-50" : "hover:bg-zinc-50"}`}
              >
                <td className="py-2 pr-3 pl-4 font-semibold md:pl-5">{label}</td>
                <td className="py-2 pr-3 whitespace-nowrap">
                  {isPace ? pace(s.speed_mps, view.units).replace(/ \/.*/, "") : speed(s.speed_mps, view.units)}
                </td>
                <td className="py-2 pr-3">
                  <div className="h-2 rounded-full bg-zinc-100">
                    <div className={`h-2 rounded-full ${tone}`} style={{ width: `${width}%` }} />
                  </div>
                </td>
                <td className="py-2 pl-2 text-right whitespace-nowrap text-zinc-600">
                  {s.elevation_diff_m == null
                    ? "–"
                    : `${s.elevation_diff_m >= 0 ? "+" : "−"}${elevation(Math.abs(s.elevation_diff_m), view.units)}`}
                </td>
                {hasHr && <td className="py-2 pl-3 text-right text-zinc-600">{s.avg_heart_rate ?? "–"}</td>}
                {hasPower && <td className="hidden py-2 text-right text-zinc-600 sm:table-cell">{s.avg_power_w ?? "–"}</td>}
                <td />
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="px-4 py-3 text-xs text-zinc-400 md:px-5">
        Totale splittijd {duration(view.splits.reduce((a, s) => a + s.time_s, 0))} (beweegtijd)
      </p>
    </section>
  );
}

function Efforts({
  efforts,
  pinnedKey,
  onPreview,
  onToggle,
}: {
  efforts: ViewEffort[];
  pinnedKey?: string;
  onPreview: (r: [number, number] | null) => void;
  onToggle: (e: ViewEffort) => void;
}) {
  return (
    <section className="card p-4 md:p-5 lg:col-span-2">
      <h2 className="section-title mb-3 flex items-center gap-2">
        <Trophy className="size-4 text-amber-500" /> Beste prestaties
      </h2>
      <ul className="flex flex-col">
        {efforts.map((e) => {
          const clickable = e.startPos != null;
          const on = pinnedKey === `effort-${e.label}`;
          return (
            <li key={e.label}>
              <button
                disabled={!clickable}
                onMouseEnter={() => clickable && onPreview([e.startPos!, e.endPos!])}
                onMouseLeave={() => onPreview(null)}
                onClick={() => onToggle(e)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-2 py-2 text-left text-sm transition disabled:cursor-default ${
                  on ? "bg-brand-50" : clickable ? "hover:bg-zinc-50" : ""
                }`}
              >
                <span className="text-zinc-600">{e.label}</span>
                <span className="text-right">
                  <span className="font-semibold tabular-nums">{e.value}</span>
                  {e.sub && <span className="ml-2 text-xs text-zinc-500 tabular-nums">{e.sub}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
