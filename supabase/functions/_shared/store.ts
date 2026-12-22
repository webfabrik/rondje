/** Opslaan van genormaliseerde activiteiten in Supabase (service role). */
import type { SupabaseClient } from "@supabase/supabase-js";
import { routeEwkt, startPointEwkt } from "./fit.ts";
import type { NormalizedActivity } from "./types.ts";

/** Welke bron-id's niet (opnieuw) geïmporteerd moeten worden. */
export async function knownSourceIds(
  db: SupabaseClient,
  userId: string,
  providerId: string,
  sourceIds: string[],
): Promise<Set<string>> {
  if (!sourceIds.length) return new Set();
  // Bekend = al opgeslagen, of door de gebruiker verwijderd (excluded_activities): die nooit opnieuw importeren.
  const known = new Set<string>();
  for (const table of ["activities", "excluded_activities"]) {
    const { data, error } = await db
      .from(table)
      .select("source_id")
      .eq("user_id", userId)
      .eq("provider_id", providerId)
      .in("source_id", sourceIds);
    if (error) throw error;
    for (const r of data ?? []) known.add(r.source_id as string);
  }
  return known;
}

/** Marge waarbinnen twee activiteiten uit verschillende bronnen dezelfde zijn. */
const SAME_ACTIVITY_MS = 10 * 60_000;

/** Heeft de gebruiker rond deze starttijd al een activiteit uit een andere bron (bv. horloge én fietscomputer)? */
export async function existsFromOtherSource(
  db: SupabaseClient,
  userId: string,
  providerId: string,
  start: Date,
): Promise<boolean> {
  const { data, error } = await db
    .from("activities")
    .select("id")
    .eq("user_id", userId)
    .neq("provider_id", providerId)
    .gte("start_time", new Date(start.getTime() - SAME_ACTIVITY_MS).toISOString())
    .lte("start_time", new Date(start.getTime() + SAME_ACTIVITY_MS).toISOString())
    .limit(1);
  if (error) throw error;
  return Boolean(data?.length);
}

const toInt = (v?: number) => (v === undefined ? null : Math.round(v));
const arr = (a?: number[]) => (a ? a.map((v) => (Number.isFinite(v) ? v : null)) : null);
const intArr = (a?: number[]) => (a ? a.map((v) => (Number.isFinite(v) ? Math.round(v) : null)) : null);

export async function saveActivity(
  db: SupabaseClient,
  ctx: { userId: string; connectionId: string; providerId: string },
  a: NormalizedActivity,
): Promise<string> {
  let rawPath: string | null = null;
  if (a.rawFile) {
    rawPath = `${ctx.userId}/${ctx.providerId}/${a.sourceId}.${a.rawFile.format}`;
    const { error } = await db.storage.from("activity-files").upload(rawPath, a.rawFile.data, {
      contentType: "application/octet-stream",
      upsert: true,
    });
    if (error) throw error;
  }

  const s = a.streams;
  const row = {
    user_id: ctx.userId,
    connection_id: ctx.connectionId,
    provider_id: ctx.providerId,
    source_id: a.sourceId,
    sport: a.sport,
    sub_sport: a.subSport ?? null,
    name: a.name ?? null,
    start_time: a.startTime.toISOString(),
    timezone: a.timezone ?? null,
    elapsed_time_s: toInt(a.elapsedTimeS),
    moving_time_s: toInt(a.movingTimeS),
    distance_m: a.distanceM ?? null,
    elevation_gain_m: a.elevationGainM ?? null,
    elevation_loss_m: a.elevationLossM ?? null,
    avg_speed_mps: a.avgSpeedMps ?? null,
    max_speed_mps: a.maxSpeedMps ?? null,
    avg_heart_rate: toInt(a.avgHeartRate),
    max_heart_rate: toInt(a.maxHeartRate),
    avg_cadence: toInt(a.avgCadence),
    avg_power_w: toInt(a.avgPowerW),
    normalized_power_w: toInt(a.normalizedPowerW),
    calories: toInt(a.calories),
    route: s ? routeEwkt(s) ?? null : null,
    start_point: s ? startPointEwkt(s) ?? null : null,
    raw_file_path: rawPath,
    raw_format: a.rawFile?.format ?? null,
    extra: a.extra ?? {},
  };
  const { data, error } = await db
    .from("activities")
    .upsert(row, { onConflict: "user_id,provider_id,source_id" })
    .select("id")
    .single();
  if (error) throw error;
  const activityId = data.id as string;

  if (s) {
    const { error: e2 } = await db.from("activity_streams").upsert({
      activity_id: activityId,
      time_s: s.timeS,
      lat: arr(s.lat),
      lng: arr(s.lng),
      altitude_m: arr(s.altitudeM),
      distance_m: arr(s.distanceM),
      speed_mps: arr(s.speedMps),
      heart_rate: intArr(s.heartRate),
      cadence: intArr(s.cadence),
      power_w: intArr(s.powerW),
      temperature_c: arr(s.temperatureC),
    });
    if (e2) throw e2;
  }
  return activityId;
}

/** Wis alles van één bron: activiteiten, originele bestanden en de lijst van eerder verwijderde activiteiten. */
export async function deleteActivitiesFrom(db: SupabaseClient, userId: string, providerId: string): Promise<void> {
  for (;;) {
    const { data, error } = await db
      .from("activities")
      .select("id, raw_file_path")
      .eq("user_id", userId)
      .eq("provider_id", providerId)
      .limit(100);
    if (error) throw error;
    if (!data?.length) break;
    const files = data.map((a) => a.raw_file_path as string | null).filter((p) => p !== null);
    if (files.length) {
      const { error: fe } = await db.storage.from("activity-files").remove(files);
      if (fe) throw fe;
    }
    const { error: de } = await db.from("activities").delete().in("id", data.map((a) => a.id as string));
    if (de) throw de;
  }
  const { error } = await db.from("excluded_activities").delete().eq("user_id", userId).eq("provider_id", providerId);
  if (error) throw error;
}
