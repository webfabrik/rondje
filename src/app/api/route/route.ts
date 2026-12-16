// Route berekenen via BRouter (server-side, zodat de app niet afhangt van CORS
// en we later makkelijk van router kunnen wisselen). Alleen voor ingelogde
// gebruikers: de proxy stuurt anderen naar /login.
import { isPlanProfile, routeLoop, routeVia, type Fetcher, type LngLat } from "@/lib/routing";

const fetcher: Fetcher = (url) =>
  fetch(url, { headers: { "User-Agent": "Rondje routeplanner" }, signal: AbortSignal.timeout(25000) });

const isLngLat = (p: unknown): p is LngLat =>
  Array.isArray(p) &&
  p.length === 2 &&
  p.every((n) => typeof n === "number" && Number.isFinite(n)) &&
  Math.abs(p[0]) <= 180 &&
  Math.abs(p[1]) <= 90;

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Ongeldig verzoek" }, { status: 400 });
  }
  const { profile } = body;
  if (!isPlanProfile(profile)) return Response.json({ error: "Onbekend profiel" }, { status: 400 });

  try {
    if (body.mode === "loop") {
      const { start, distance_km, direction } = body;
      if (!isLngLat(start)) return Response.json({ error: "Kies een startpunt" }, { status: 400 });
      const km = Number(distance_km);
      if (!(km >= 1 && km <= 300)) return Response.json({ error: "Afstand moet tussen 1 en 300 km liggen" }, { status: 400 });
      const dir = Number.isFinite(Number(direction)) ? Number(direction) : Math.random() * 360;
      return Response.json(await routeLoop(start, km * 1000, profile, dir, fetcher));
    }
    const { points } = body;
    if (!Array.isArray(points) || points.length < 2 || points.length > 50 || !points.every(isLngLat))
      return Response.json({ error: "Geef 2 tot 50 punten" }, { status: 400 });
    return Response.json(await routeVia(points, profile, fetcher));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return Response.json({ error: msg.includes("aborted") ? "De router reageerde niet op tijd. Probeer het nog eens." : msg }, { status: 502 });
  }
}
