/** Staafjes per week (server-side SVG). Tooltip per week via <title>, met een ruim raakvlak. */
export function WeeklyBars(props: { data: { week: string; value: number; tooltip: string }[]; unit: string }) {
  // Smal scherm: eigen, smallere tekening zodat de tekst leesbaar blijft.
  return (
    <>
      <div className="sm:hidden">
        <WeeklyBarsSvg {...props} W={340} />
      </div>
      <div className="hidden sm:block">
        <WeeklyBarsSvg {...props} W={600} />
      </div>
    </>
  );
}

function WeeklyBarsSvg({ data, unit, W }: { data: { week: string; value: number; tooltip: string }[]; unit: string; W: number }) {
  const H = 160;
  const top = 16;
  const bottom = 22;
  const left = 30;
  const maxV = Math.max(1, ...data.map((d) => d.value));
  const step = niceStep(maxV);
  const yMax = Math.ceil(maxV / step) * step;
  const slot = (W - left) / data.length;
  const bw = Math.min(28, slot * 0.6);
  const y = (v: number) => top + (H - top - bottom) * (1 - v / yMax);
  const ticks = Array.from({ length: Math.round(yMax / step) + 1 }, (_, i) => i * step);
  const label = (iso: string) => {
    const [, m, d] = iso.split("-").map(Number);
    return `${d}/${m}`;
  };
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Tijd per week in ${unit}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} x2={W} y1={y(t)} y2={y(t)} className="stroke-zinc-100" strokeWidth={1} />
            <text x={left - 6} y={y(t) + 3.5} textAnchor="end" className="fill-zinc-400 text-[10px] tabular-nums">
              {t}
              {t === yMax ? unit : ""}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = left + slot * i + slot / 2;
          const h = Math.max(0, y(0) - y(d.value));
          const last = i === data.length - 1;
          return (
            <g key={d.week} className="group">
              <title>{`Week van ${label(d.week)}: ${d.tooltip}`}</title>
              <rect x={cx - slot / 2} y={top} width={slot} height={H - top - bottom} className="fill-transparent group-hover:fill-zinc-50" />
              {h > 0 && (
                <path
                  d={roundedTop(cx - bw / 2, y(d.value), bw, h, Math.min(4, h))}
                  className={last ? "fill-brand-500" : "fill-brand-300 group-hover:fill-brand-400"}
                />
              )}
              {(i % 2 === data.length % 2 || last) && (
                <text x={cx} y={H - 6} textAnchor="middle" className="fill-zinc-400 text-[10px]">
                  {last ? "nu" : label(d.week)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="sr-only">
        {data.map((d) => `Week van ${label(d.week)}: ${d.tooltip}`).join(". ")}
      </figcaption>
    </figure>
  );
}

function roundedTop(x: number, y: number, w: number, h: number, r: number) {
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

function niceStep(max: number) {
  const raw = max / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5, 10]) if (raw <= m * p) return m * p;
  return 10 * p;
}
