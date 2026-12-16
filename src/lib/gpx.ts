// GPX 1.1 maken van een route (ook bruikbaar in de latere app).
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function toGpx(opts: {
  name: string;
  coords: [number, number][]; // [lng, lat]
  elevations?: (number | null)[] | null;
  creator?: string;
}): string {
  const pts = opts.coords
    .map(([lng, lat], i) => {
      const ele = opts.elevations?.[i];
      return `      <trkpt lat="${lat.toFixed(6)}" lon="${lng.toFixed(6)}">${
        ele != null ? `<ele>${ele.toFixed(1)}</ele>` : ""
      }</trkpt>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="${esc(opts.creator ?? "Rondje")}" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${esc(opts.name)}</name></metadata>
  <trk>
    <name>${esc(opts.name)}</name>
    <trkseg>
${pts}
    </trkseg>
  </trk>
</gpx>
`;
}

export function gpxFileName(name: string) {
  return `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "route"}.gpx`;
}
