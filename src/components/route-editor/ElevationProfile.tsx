"use client";
import { useMemo, useRef } from "react";
import { gradientColor, gradients } from "@/lib/route-editor";
import { ROUTE_CASING, ROUTE_COLOR } from "@/lib/brand";

const W = 1000;
const H = 200;
const PAD_T = 10;
const PAD_B = 4;

/**
 * Hoogteprofiel met kleur per helling. Bewegen over het profiel geeft de
 * afstand door (onHover), zodat de kaart een punt kan tonen; andersom toont
 * het profiel een cursor op `hoverD` (bijv. als je over de route op de kaart beweegt).
 */
export function ElevationProfile({
  dist,
  ele,
  hoverD,
  onHover,
  className = "",
}: {
  dist: number[];
  ele: (number | null)[];
  hoverD: number | null;
  onHover?: (d: number | null) => void;
  className?: string;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const data = useMemo(() => prepare(dist, ele), [dist, ele]);

  if (!data) {
    return (
      <div className={`flex items-center justify-center text-xs text-zinc-500 ${className}`}>
        {dist.length > 1 ? "Geen hoogtegegevens voor deze route" : "Zet minstens twee punten voor een hoogteprofiel"}
      </div>
    );
  }
  const { total, y0, y1, sx, sy, slices, line, grad } = data;

  const move = (clientX: number) => {
    const r = svg.current?.getBoundingClientRect();
    if (!r || !onHover) return;
    onHover(Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * total);
  };

  let tip: { x: number; y: number; d: number; e: number | null; g: number | null } | null = null;
  if (hoverD != null && hoverD >= 0 && hoverD <= total) {
    const j = lowerIndex(data.d, hoverD);
    const t = j + 1 < data.d.length ? (hoverD - data.d[j]) / (data.d[j + 1] - data.d[j] || 1) : 0;
    const e1 = data.e[j];
    const e2 = data.e[Math.min(j + 1, data.e.length - 1)];
    const e = e1 != null && e2 != null ? e1 + (e2 - e1) * t : (e1 ?? e2);
    tip = { x: sx(hoverD), y: e != null ? sy(e) : H, d: hoverD, e, g: grad[j] };
  }

  const ticks = kmTicks(total);

  return (
    <div className={`relative select-none ${className}`}>
      <div className="absolute inset-y-0 left-0 flex w-10 flex-col justify-between py-1 text-[10px] text-zinc-500">
        <span>{Math.round(y1)} m</span>
        <span>{Math.round(y0)} m</span>
      </div>
      <div className="absolute inset-y-0 left-10 right-0">
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="h-[calc(100%-14px)] w-full touch-none"
          onPointerMove={(e) => move(e.clientX)}
          onPointerDown={(e) => move(e.clientX)}
          onPointerLeave={(e) => e.pointerType === "mouse" && onHover?.(null)}
          role="img"
          aria-label="Hoogteprofiel"
        >
          {slices.map((s, i) => (
            <path key={i} d={s.d} fill={s.color} fillOpacity={0.55} />
          ))}
          <path d={line} fill="none" stroke="#27272a" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          {tip && (
            <>
              <line x1={tip.x} x2={tip.x} y1={0} y2={H} stroke="#18181b" strokeWidth={1} vectorEffect="non-scaling-stroke" />
              {tip.e != null && <circle cx={tip.x} cy={tip.y} r={4} fill={ROUTE_COLOR} stroke={ROUTE_CASING} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
            </>
          )}
        </svg>
        <div className="relative h-3.5 text-[10px] text-zinc-500">
          {ticks.map((t) => (
            <span key={t} className="absolute -translate-x-1/2" style={{ left: `${(t / total) * 100}%` }}>
              {fmtKm(t)}
            </span>
          ))}
        </div>
        {tip && (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md bg-zinc-900 px-2 py-1 text-[11px] whitespace-nowrap text-white shadow"
            style={{ left: `${Math.min(92, Math.max(8, (tip.x / W) * 100))}%` }}
          >
            {fmtKm(tip.d)} · {tip.e != null ? `${Math.round(tip.e)} m` : "–"}
            {tip.g != null && ` · ${tip.g >= 0 ? "+" : ""}${tip.g.toLocaleString("nl-NL", { maximumFractionDigits: 1 })}%`}
          </div>
        )}
      </div>
    </div>
  );
}

function fmtKm(m: number) {
  const k = m / 1000;
  return `${k.toLocaleString("nl-NL", { maximumFractionDigits: k < 10 ? 1 : 0 })} km`;
}

function kmTicks(total: number): number[] {
  const km = total / 1000;
  const step = [0.5, 1, 2, 5, 10, 20, 25, 50, 100].find((s) => km / s <= 6) ?? 200;
  const out: number[] = [];
  for (let t = step; t < km - step * 0.3; t += step) out.push(t * 1000);
  return out;
}

function lowerIndex(a: number[], v: number) {
  let lo = 0;
  let hi = a.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (a[mid] <= v) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Terugbrengen naar max. ~600 punten en paden opbouwen. */
function prepare(dist: number[], ele: (number | null)[]) {
  const n = dist.length;
  if (n < 2 || ele.filter((e) => e != null).length < 2) return null;
  const total = dist[n - 1];
  if (!(total > 0)) return null;
  const step = Math.max(1, Math.floor(n / 600));
  const d: number[] = [];
  const e: (number | null)[] = [];
  for (let j = 0; j < n; j += step) {
    d.push(dist[j]);
    e.push(ele[j]);
  }
  if (d[d.length - 1] !== total) {
    d.push(total);
    e.push(ele[n - 1]);
  }
  const known = e.filter((x): x is number => x != null);
  let y0 = Math.min(...known);
  let y1 = Math.max(...known);
  // Vlakke routes niet opblazen: minstens 40 m bereik tonen.
  if (y1 - y0 < 40) {
    const mid = (y0 + y1) / 2;
    y0 = mid - 20;
    y1 = mid + 20;
  }
  const sx = (v: number) => (v / total) * W;
  const sy = (v: number) => PAD_T + (1 - (v - y0) / (y1 - y0)) * (H - PAD_T - PAD_B);
  const grad = gradients(d, e, 100);

  let line = "";
  let pen = false;
  d.forEach((x, i) => {
    if (e[i] == null) {
      pen = false;
      return;
    }
    line += `${pen ? "L" : "M"}${sx(x).toFixed(1)},${sy(e[i]!).toFixed(1)}`;
    pen = true;
  });

  // Gekleurde vlakken onder de lijn, per reeks met dezelfde hellingskleur.
  const slices: { d: string; color: string }[] = [];
  let i = 0;
  while (i < d.length - 1) {
    if (e[i] == null || e[i + 1] == null) {
      i++;
      continue;
    }
    const color = gradientColor(grad[i + 1]);
    let k = i + 1;
    while (k < d.length - 1 && e[k + 1] != null && gradientColor(grad[k + 1]) === color) k++;
    let p = `M${sx(d[i]).toFixed(1)},${H}`;
    for (let q = i; q <= k; q++) p += `L${sx(d[q]).toFixed(1)},${sy(e[q]!).toFixed(1)}`;
    p += `L${sx(d[k]).toFixed(1)},${H}Z`;
    slices.push({ d: p, color });
    i = k;
  }
  return { total, y0, y1, sx, sy, slices, line, grad, d, e };
}
