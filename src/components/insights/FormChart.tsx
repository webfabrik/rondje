import type { FormPoint } from "@/lib/insights";

/**
 * Fitheid en vermoeidheid over de laatste 90 dagen (twee lijnen, één as) en
 * de vorm (verschil) als getal. Tooltip per week via <title>.
 */
export function FormChart(props: { points: FormPoint[] }) {
  // Smal scherm: eigen, smallere tekening zodat de tekst leesbaar blijft.
  return (
    <>
      <div className="sm:hidden">
        <FormChartSvg {...props} W={340} />
      </div>
      <div className="hidden sm:block">
        <FormChartSvg {...props} W={600} />
      </div>
    </>
  );
}

function FormChartSvg({ points, W }: { points: FormPoint[]; W: number }) {
  if (points.length < 2) return null;
  const H = 150;
  const top = 10;
  const bottom = 20;
  const maxV = Math.max(10, ...points.map((p) => Math.max(p.fitness, p.fatigue))) * 1.1;
  const x = (i: number) => (W * i) / (points.length - 1);
  const y = (v: number) => top + (H - top - bottom) * (1 - v / maxV);
  const line = (k: "fitness" | "fatigue") => points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join("");
  const last = points[points.length - 1];
  const fmt = (v: number) => Math.round(v).toLocaleString("nl-NL");
  const dateLabel = (iso: string) => {
    const [, m, d] = iso.split("-").map(Number);
    return `${d}/${m}`;
  };
  // Raakvlakken per 7 dagen voor de tooltip.
  const buckets = points.map((p, i) => ({ p, i })).filter(({ i }) => i % 7 === (points.length - 1) % 7);
  return (
    <div>
      <dl className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <div className="flex items-center gap-2">
          <span className="h-0.5 w-4 rounded bg-brand-500" aria-hidden="true" />
          <dt className="text-zinc-500">Fitheid</dt>
          <dd className="font-semibold tabular-nums">{fmt(last.fitness)}</dd>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-0.5 w-4 rounded bg-zinc-400" aria-hidden="true" />
          <dt className="text-zinc-500">Vermoeidheid</dt>
          <dd className="font-semibold tabular-nums">{fmt(last.fatigue)}</dd>
        </div>
        <div className="flex items-center gap-2">
          <dt className="text-zinc-500">Vorm</dt>
          <dd className="font-semibold tabular-nums">
            {last.form > 0 ? "+" : ""}
            {fmt(last.form)}
          </dd>
        </div>
      </dl>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Fitheid en vermoeidheid, laatste 90 dagen">
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} className="stroke-zinc-200" />
        <path d={line("fatigue")} fill="none" className="stroke-zinc-400" strokeWidth={2} strokeLinejoin="round" />
        <path d={line("fitness")} fill="none" className="stroke-brand-500" strokeWidth={2} strokeLinejoin="round" />
        {buckets.map(({ p, i }) => (
          <g key={p.date} className="group">
            <title>{`${dateLabel(p.date)}: fitheid ${fmt(p.fitness)}, vermoeidheid ${fmt(p.fatigue)}, vorm ${fmt(p.form)}`}</title>
            <rect x={x(i) - (W / points.length) * 3.5} y={top} width={(W / points.length) * 7} height={H - top - bottom} className="fill-transparent" />
            <circle cx={x(i)} cy={y(p.fitness)} r={4} className="fill-brand-500 stroke-white opacity-0 group-hover:opacity-100" strokeWidth={2} />
            <text x={Math.min(W - 14, Math.max(14, x(i)))} y={H - 5} textAnchor="middle" className="fill-zinc-400 text-[10px]">
              {i % 28 === (points.length - 1) % 28 ? (i === points.length - 1 ? "nu" : dateLabel(p.date)) : ""}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
