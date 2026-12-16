import type { RoutePreview as Preview } from "@/lib/api";

/**
 * Kleine routelijn als SVG, zonder kaarttegels (geen extra verzoeken).
 * Het pad komt kant-en-klaar uit de database (activities.route_preview).
 */
export function RoutePreview({ preview, className = "" }: { preview: Preview; className?: string }) {
  const pad = 8;
  // Vierkant vak, lijn in het midden.
  const size = 100 + pad * 2;
  const dx = (100 - preview.w) / 2 + pad;
  const dy = (100 - preview.h) / 2 + pad;
  const start = preview.d.match(/^M\s*(-?[\d.]+)\s+(-?[\d.]+)/);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={className} aria-hidden="true">
      <g transform={`translate(${dx} ${dy})`}>
        <path
          d={preview.d}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        {start && <circle cx={start[1]} cy={start[2]} r={4} className="fill-white stroke-current" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
      </g>
    </svg>
  );
}
