// Eenvoudige SVG-lijngrafiek (geen extra library nodig).
export function LineChart({
  label,
  unit,
  x,
  y,
  color = "#ea580c",
}: {
  label: string;
  unit: string;
  x: number[];
  y: (number | null)[];
  color?: string;
}) {
  const pts = x.map((xv, i) => [xv, y[i]] as const).filter((p): p is readonly [number, number] => p[1] != null);
  if (pts.length < 2) return null;
  const W = 800;
  const H = 140;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const sx = (v: number) => ((v - x0) / (x1 - x0 || 1)) * W;
  const sy = (v: number) => H - ((v - y0) / (y1 - y0 || 1)) * (H - 10) - 5;
  const step = Math.max(1, Math.floor(pts.length / 800));
  const d = pts
    .filter((_, i) => i % step === 0)
    .map((p, i) => `${i ? "L" : "M"}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`)
    .join("");
  const avg = ys.reduce((a, b) => a + b, 0) / ys.length;
  return (
    <figure className="rounded-lg border border-zinc-200 bg-white p-3">
      <figcaption className="mb-1 flex justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-zinc-500">
          gem. {Math.round(avg)} {unit} · min {Math.round(y0)} · max {Math.round(y1)}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-32 w-full" preserveAspectRatio="none" role="img" aria-label={label}>
        <path d={d} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </svg>
    </figure>
  );
}
