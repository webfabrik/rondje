// Datatoegang voor Inzichten. Neemt een Supabase-client als parameter (ook bruikbaar in de app).
// Rekenwerk staat in insights.ts; de beste prestaties rekent de database uit bij elke sync.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Sport } from "./connectors/types";
import type { Highlight, LoadActivity, WeekRow } from "./insights";

/** Highlights (records, langste, meeste hoogtemeters) voor een set activiteiten. */
export async function highlightsFor(db: SupabaseClient, activityIds: string[]) {
  if (!activityIds.length) return [] as Highlight[];
  const { data, error } = await db
    .from("activity_highlights")
    .select("activity_id, sport, kind, effort_kind, target, value, current_rank")
    .in("activity_id", activityIds);
  if (error) throw error;
  return (data ?? []) as Highlight[];
}

/** Totalen per week en sport, alle weken. */
export async function activityWeeks(db: SupabaseClient) {
  const { data, error } = await db
    .from("activity_weeks")
    .select("sport, week, activities, distance_m, time_s, elevation_gain_m, longest_m, max_elevation_m")
    .order("week");
  if (error) throw error;
  return (data ?? []) as WeekRow[];
}

export interface PersonalRecord {
  sport: Sport;
  kind: "distance" | "power";
  target: number;
  value: number;
  activity_id: string;
  start_time: string;
}

export async function personalRecords(db: SupabaseClient) {
  const { data, error } = await db
    .from("personal_records")
    .select("sport, kind, target, value, activity_id, start_time")
    .order("target");
  if (error) throw error;
  return (data ?? []) as PersonalRecord[];
}

export interface RecordActivity {
  id: string;
  name: string | null;
  sport: Sport;
  start_time: string;
  distance_m: number | null;
  elevation_gain_m: number | null;
}

/** Langste activiteit en meeste hoogtemeters per sport. */
export async function longestPerSport(db: SupabaseClient) {
  const cols = "id, name, sport, start_time, distance_m, elevation_gain_m";
  const [dist, elev] = await Promise.all([
    db.from("activities").select(cols).gt("distance_m", 0).order("distance_m", { ascending: false }).limit(200),
    db.from("activities").select(cols).gt("elevation_gain_m", 0).order("elevation_gain_m", { ascending: false }).limit(200),
  ]);
  if (dist.error) throw dist.error;
  if (elev.error) throw elev.error;
  const first = (rows: RecordActivity[]) => {
    const m = new Map<Sport, RecordActivity>();
    for (const r of rows) if (!m.has(r.sport)) m.set(r.sport, r);
    return m;
  };
  return { longest: first(dist.data as RecordActivity[]), mostElevation: first(elev.data as RecordActivity[]) };
}

/** Activiteiten sinds `since` met wat nodig is voor de trainingsbelasting. */
export async function loadActivities(db: SupabaseClient, since: Date) {
  const { data, error } = await db
    .from("activities")
    .select("start_time, moving_time_s, elapsed_time_s, avg_heart_rate")
    .gte("start_time", since.toISOString())
    .order("start_time");
  if (error) throw error;
  return (data ?? []).map(
    (r): LoadActivity => ({
      start_time: r.start_time as string,
      time_s: (r.moving_time_s ?? r.elapsed_time_s) as number | null,
      avg_heart_rate: r.avg_heart_rate as number | null,
    }),
  );
}
