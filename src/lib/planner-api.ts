// Opslaan van geplande routes in de gedeelde routes-tabel.
import type { SupabaseClient } from "@supabase/supabase-js";
import { PLAN_PROFILES, type PlanProfile, type PlannedRoute } from "./routing";

/** EWKT voor een geography-kolom (PostgREST zet tekst om naar geography). */
export function lineEwkt(coords: [number, number][]): string {
  return `SRID=4326;LINESTRING(${coords.map(([x, y]) => `${x.toFixed(6)} ${y.toFixed(6)}`).join(",")})`;
}

export async function savePlannedRoute(
  db: SupabaseClient,
  name: string,
  profile: PlanProfile,
  source: "planner" | "generated",
  route: PlannedRoute,
  workoutId?: string,
): Promise<string> {
  const { data, error } = await db
    .from("routes")
    .insert({
      name,
      sport: PLAN_PROFILES[profile].sport,
      source, // user_id vult de database zelf in (default auth.uid())
      distance_m: route.distance_m,
      elevation_gain_m: route.elevation_gain_m,
      elevation_loss_m: route.elevation_loss_m,
      route: lineEwkt(route.coords),
      elevation_m: route.elevation_m,
      waypoints: { profile, points: route.waypoints },
    })
    .select("id")
    .single();
  if (error) throw error;
  const id = data.id as string;
  if (workoutId) {
    // Koppelen aan een geplande training (trainingsplan); RLS laat alleen eigen trainingen toe.
    const { error: linkError } = await db.from("planned_workouts").update({ route_id: id }).eq("id", workoutId);
    if (linkError) throw new Error(`Route opgeslagen, maar koppelen aan de training mislukte: ${linkError.message}`);
  }
  return id;
}
