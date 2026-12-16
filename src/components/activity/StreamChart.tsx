"use client";
import { useMemo, useRef } from "react";
import type { ChartSeries } from "@/lib/activity-view";
import type { Units } from "@/lib/format";
import { formatValue } from "./format-value";

const W = 1000;
const H = 100;

/** Eén grafiek van een stream. Hover wordt gedeeld met kaart en andere grafieken via hoverPos. */
export function StreamChart({
  series,
  x,
  units,
  hoverPos,
  onHover,
  highlight,
  compact = false,
}: {
  series: ChartSeries;
  x: number[];
  units: Units;
  hoverPos: number | null;
  onHover: (pos: number | null) => void;
  highlight: [number, number] | null;
  compact?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { line, area, y0, y1 } = useMemo(() => path(series.values, x), [series.values, x]);
  const x0 = x[0];
  const x1 = x[x.length - 1] || 1;
  const pct = (xv: number) => ((xv - x0) / (x1 - x0 || 1)) * 100;

  function move(e: React.PointerEvent) {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const xv = x0 + ((e.clientX - r.left) / r.width) * (x1 - x0);
    onHover(nearest(x, xv));
  }

  const hv = hoverPos != null ? series.values[hoverPos] : null;
  return (
    <figure className="select-none">
      <figcaption className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="flex items-center gap-2 font-semibold">
          <span className="size-2.5 rounded-full" style={{ background: series.color }} />
          {series.label}
        </span>
        <span className="text-xs text-zinc-500 tabular-nums">
          {hoverPos != null ? (
            <span className="font-semibold text-zinc-900">
              {formatValue(hv, series.format, units)} {series.unit}
            </span>
          ) : (
            <>
              gem. <b className="text-zinc-800">{formatValue(series.avg, series.format, units)}</b> · max{" "}
              <b className="text-zinc-800">{formatValue(series.max, series.format, units)}</b> {series.unit}
            </>
          )}
        </span>
      </figcaption>
      <div
        ref={box}
        className={`relative touch-pan-y ${compact ? "h-16" : "h-24"} cursor-crosshair`}
        onPointerMove={move}
        onPointerDown={move}
        onPointerLeave={() => onHover(null)}
      >
        {highlight && (
          <div
            className="absolute inset-y-0 bg-zinc-900/[0.06]"
            style={{ left: `${pct(x[highlight[0]])}%`, width: `${pct(x[highlight[1]]) - pct(x[highlight[0]])}%` }}
          />
        )}
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
          <defs>
            <linearGradient id={`g-${series.key}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={series.color} stopOpacity={series.area ? 0.35 : 0.18} />
              <stop offset="100%" stopColor={series.color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <path d={area} fill={`url(#g-${series.key})`} />
          <path d={line} fill="none" stroke={series.color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
        <div className="pointer-events-none absolute inset-y-0 right-0 flex flex-col justify-between py-0.5 text-[10px] text-zinc-400 tabular-nums">
          <span>{formatValue(y1, series.format, units)}</span>
          <span>{formatValue(y0, series.format, units)}</span>
        </div>
        {hoverPos != null && (
          <div className="pointer-events-none absolute inset-y-0 w-px bg-zinc-900/70" style={{ left: `${pct(x[hoverPos])}%` }}>
            {hv != null && (
              <span
                className="absolute size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white shadow"
                style={{ background: series.color, bottom: `${((hv - y0) / (y1 - y0 || 1)) * 90 + 3}%`, left: "50%" }}
              />
            )}
          </div>
        )}
      </div>
    </figure>
  );
}

function nearest(x: number[], v: number) {
  let lo = 0;
  let hi = x.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (x[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function path(values: (number | null)[], x: number[]) {
  const pts: [number, number][] = [];
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v != null && Number.isFinite(v)) pts.push([x[i], v]);
  }
  if (pts.length < 2) return { line: "", area: "", y0: 0, y1: 0 };
  const ys = pts.map((p) => p[1]).sort((a, b) => a - b);
  // Uitschieters negeren voor de schaal (0,5%–99,5%).
  let y0 = ys[Math.floor(ys.length * 0.005)];
  let y1 = ys[Math.ceil(ys.length * 0.995) - 1];
  if (y1 - y0 < 1e-6) {
    y0 -= 1;
    y1 += 1;
  }
  const pad = (y1 - y0) * 0.08;
  y0 = Math.max(ys[0], y0 - pad);
  y1 = y1 + pad;
  const xa = x[0];
  const xb = x[x.length - 1] || 1;
  const sx = (v: number) => (((v - xa) / (xb - xa || 1)) * W).toFixed(1);
  const sy = (v: number) => (H - 3 - ((Math.min(Math.max(v, y0), y1) - y0) / (y1 - y0)) * (H * 0.9)).toFixed(1);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${sx(p[0])},${sy(p[1])}`).join("");
  const area = `${line}L${sx(pts[pts.length - 1][0])},${H}L${sx(pts[0][0])},${H}Z`;
  return { line, area, y0, y1 };
}
