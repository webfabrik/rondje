// Opslaan van geplande routes in de gedeelde routes-tabel.
import type { SupabaseClient } from "@supabase/supabase-js";
import { PLAN_PROFILES, type PlanProfile } from "./routing";
import type { MergedRoute, SavedEditorData } from "./route-editor";
import { parsePoint } from "./location";

/** EWKT voor een geography-kolom (PostgREST zet tekst om naar geography). */
export function lineEwkt(coords: [number, number][]): string {
  return `SRID=4326;LINESTRING(${coords.map(([x, y]) => `${x.toFixed(6)} ${y.toFixed(6)}`).join(",")})`;
}

/** Route uit de routebouwer opslaan: nieuw (zonder id) of bijwerken (met id). Geeft het id terug. */
export async function saveEditorRoute(
  db: SupabaseClient,
  opts: {
    id?: string;
    name: string;
    profile: PlanProfile;
    source: "planner" | "generated" | "gpx";
    route: MergedRoute;
    data: SavedEditorData;
    workoutId?: string;
  },
): Promise<string> {
  const { route } = opts;
  const row = {
    name: opts.name,
    sport: PLAN_PROFILES[opts.profile].sport,
    distance_m: route.distance_m,
    elevation_gain_m: route.elevation_gain_m,
    elevation_loss_m: route.elevation_loss_m,
    route: lineEwkt(route.coords),
    elevation_m: route.ele,
    waypoints: opts.data,
  };
  let id = opts.id;
  if (id) {
    const { error } = await db.from("routes").update(row).eq("id", id);
    if (error) throw error;
  } else {
    const { data, error } = await db
      .from("routes")
      .insert({ ...row, source: opts.source })
      .select("id")
      .single();
    if (error) throw error;
    id = data.id as string;
  }
  if (opts.workoutId) {
    const { error } = await db.from("planned_workouts").update({ route_id: id }).eq("id", opts.workoutId);
    if (error) throw new Error(`Route opgeslagen, maar koppelen aan de training mislukte: ${error.message}`);
  }
  return id!;
}

/** Startpunt van je laatste activiteit met GPS: startpunt van de kaart als je locatie niet bekend is. */
export async function lastActivityStart(db: SupabaseClient): Promise<[number, number] | null> {
  const { data, error } = await db
    .from("activities")
    .select("start_point")
    .not("start_point", "is", null)
    .order("start_time", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return parsePoint(data?.start_point);
}
