// Datatoegang voor trainingsplannen (website en later de app).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ActivityListItem } from "./api";
import type { HistoryActivity, NewWorkout, PlanSport, RouteOption, WorkoutKind } from "./training";

export interface TrainingPlan {
  id: string;
  name: string;
  sport: PlanSport;
  goal: string | null;
  goal_distance_m: number | null;
  goal_date: string | null;
  start_date: string;
  created_at: string;
}

export interface PlannedWorkout {
  id: string;
  plan_id: string;
  date: string;
  kind: WorkoutKind;
  title: string | null;
  distance_m: number | null;
  duration_s: number | null;
  notes: string | null;
  done: boolean;
  activity_id: string | null;
  route_id: string | null;
}

const PLAN_COLS = "id, name, sport, goal, goal_distance_m, goal_date, start_date, created_at";
const WORKOUT_COLS = "id, plan_id, date, kind, title, distance_m, duration_s, notes, done, activity_id, route_id";

export async function listPlans(db: SupabaseClient) {
  const { data, error } = await db.from("training_plans").select(PLAN_COLS).order("start_date", { ascending: false });
  if (error) throw error;
  return (data ?? []) as TrainingPlan[];
}

export async function getPlan(db: SupabaseClient, id: string) {
  const { data, error } = await db.from("training_plans").select(PLAN_COLS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data as TrainingPlan | null;
}

export async function createPlan(
  db: SupabaseClient,
  plan: Omit<TrainingPlan, "id" | "created_at">,
  workouts: NewWorkout[] = [],
) {
  const { data, error } = await db.from("training_plans").insert(plan).select("id").single();
  if (error) throw error;
  if (workouts.length) await addWorkouts(db, data.id, workouts);
  return data.id as string;
}

export async function deletePlan(db: SupabaseClient, id: string) {
  const { error } = await db.from("training_plans").delete().eq("id", id);
  if (error) throw error;
}

export async function listWorkouts(db: SupabaseClient, planId: string) {
  const { data, error } = await db.from("planned_workouts").select(WORKOUT_COLS).eq("plan_id", planId).order("date");
  if (error) throw error;
  return (data ?? []) as PlannedWorkout[];
}

export async function addWorkouts(db: SupabaseClient, planId: string, workouts: NewWorkout[]) {
  const { error } = await db.from("planned_workouts").insert(workouts.map((w) => ({ ...w, plan_id: planId })));
  if (error) throw error;
}

export async function updateWorkout(
  db: SupabaseClient,
  id: string,
  patch: Partial<Omit<PlannedWorkout, "id" | "plan_id">>,
) {
  const { error } = await db.from("planned_workouts").update(patch).eq("id", id);
  if (error) throw error;
}

export async function deleteWorkout(db: SupabaseClient, id: string) {
  const { error } = await db.from("planned_workouts").delete().eq("id", id);
  if (error) throw error;
}

/** Activiteiten in een datumbereik (ruim genomen, voor het koppelen aan trainingen). */
export async function activitiesBetween(db: SupabaseClient, from: string, to: string) {
  const { data, error } = await db
    .from("activities")
    .select(
      "id, name, sport, sub_sport, start_time, distance_m, moving_time_s, elapsed_time_s, elevation_gain_m, avg_heart_rate, provider_id",
    )
    .gte("start_time", `${from}T00:00:00+14:00`)
    .lte("start_time", `${to}T23:59:59-12:00`)
    .order("start_time");
  if (error) throw error;
  return (data ?? []) as ActivityListItem[];
}

/** Activiteiten van de laatste dagen, om je huidige vorm te bepalen. */
export async function recentActivities(db: SupabaseClient, days = 56) {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const { data, error } = await db
    .from("activities")
    .select("sport, start_time, distance_m")
    .gte("start_time", since)
    .order("start_time", { ascending: false });
  if (error) throw error;
  return (data ?? []) as HistoryActivity[];
}

/** Opgeslagen routes (zonder lijn), om aan trainingen te koppelen. */
export async function listRouteOptions(db: SupabaseClient) {
  const { data, error } = await db.from("routes").select("id, name, sport, distance_m").order("name");
  if (error) throw error;
  return (data ?? []) as RouteOption[];
}
