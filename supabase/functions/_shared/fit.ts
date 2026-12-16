/**
 * .FIT-bestand -> eigen activiteitenformaat (samenvatting + tijdreeksen).
 * Puur TypeScript, draait in Deno (Supabase-functie) en in Node (tests, later app/website).
 */
import { Decoder, Stream } from "@garmin/fitsdk";
import type { ActivityStreams, NormalizedActivity, Sport } from "./types.ts";

const SEMI_TO_DEG = 180 / 2 ** 31;

export function sportFromFit(sport?: string): Sport {
  switch (sport) {
    case "running":
      return "run";
    case "cycling":
    case "eBiking":
      return "ride";
    case "walking":
      return "walk";
    case "hiking":
      return "hike";
    case "swimming":
      return "swim";
    default:
      return "other";
  }
}

type Rec = Record<string, unknown>;
const num = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? v : undefined;
const round = (v: number | undefined, d = 0) =>
  v === undefined ? undefined : Math.round(v * 10 ** d) / 10 ** d;

export type ParsedFit = Omit<NormalizedActivity, "sourceId" | "rawFile">;

export function parseFit(bytes: Uint8Array): ParsedFit {
  const stream = Stream.fromByteArray(Array.from(bytes));
  const decoder = new Decoder(stream);
  if (!decoder.isFIT()) throw new Error("Geen geldig .FIT-bestand");
  const { messages, errors } = decoder.read();
  if (errors.length && !messages?.recordMesgs?.length) {
    throw new Error(`FIT kon niet worden gelezen: ${errors[0]}`);
  }

  const session = (messages.sessionMesgs?.[0] ?? {}) as unknown as Rec;
  const records = (messages.recordMesgs ?? []) as unknown as Rec[];
  const startTime = (session.startTime as Date | undefined) ??
    (records[0]?.timestamp as Date | undefined);
  if (!startTime) throw new Error("FIT bevat geen starttijd");
  const t0 = startTime.getTime();

  const streams: ActivityStreams = {
    timeS: [],
    lat: [],
    lng: [],
    altitudeM: [],
    distanceM: [],
    speedMps: [],
    heartRate: [],
    cadence: [],
    powerW: [],
    temperatureC: [],
  };
  const has = {
    lat: false,
    alt: false,
    dist: false,
    speed: false,
    hr: false,
    cad: false,
    pow: false,
    temp: false,
  };
  for (const r of records) {
    const ts = r.timestamp as Date | undefined;
    if (!ts) continue;
    const lat = num(r.positionLat);
    const lng = num(r.positionLong);
    const alt = num(r.enhancedAltitude) ?? num(r.altitude);
    const dist = num(r.distance);
    const speed = num(r.enhancedSpeed) ?? num(r.speed);
    const hr = num(r.heartRate);
    const cad = num(r.cadence);
    const pow = num(r.power);
    const temp = num(r.temperature);
    streams.timeS.push(Math.round((ts.getTime() - t0) / 1000));
    streams.lat!.push(lat !== undefined ? round(lat * SEMI_TO_DEG, 6)! : NaN);
    streams.lng!.push(lng !== undefined ? round(lng * SEMI_TO_DEG, 6)! : NaN);
    streams.altitudeM!.push(alt ?? NaN);
    streams.distanceM!.push(dist ?? NaN);
    streams.speedMps!.push(speed ?? NaN);
    streams.heartRate!.push(hr ?? NaN);
    streams.cadence!.push(cad ?? NaN);
    streams.powerW!.push(pow ?? NaN);
    streams.temperatureC!.push(temp ?? NaN);
    if (lat !== undefined && lng !== undefined) has.lat = true;
    if (alt !== undefined) has.alt = true;
    if (dist !== undefined) has.dist = true;
    if (speed !== undefined) has.speed = true;
    if (hr !== undefined) has.hr = true;
    if (cad !== undefined) has.cad = true;
    if (pow !== undefined) has.pow = true;
    if (temp !== undefined) has.temp = true;
  }
  if (!has.lat) {
    delete streams.lat;
    delete streams.lng;
  }
  if (!has.alt) delete streams.altitudeM;
  if (!has.dist) delete streams.distanceM;
  if (!has.speed) delete streams.speedMps;
  if (!has.hr) delete streams.heartRate;
  if (!has.cad) delete streams.cadence;
  if (!has.pow) delete streams.powerW;
  if (!has.temp) delete streams.temperatureC;

  const sport = sportFromFit(session.sport as string | undefined);
  return {
    sport,
    subSport: (session.subSport as string | undefined) &&
        session.subSport !== "generic"
      ? (session.subSport as string)
      : undefined,
    startTime,
    elapsedTimeS: round(num(session.totalElapsedTime)),
    movingTimeS: round(num(session.totalTimerTime)),
    distanceM: round(num(session.totalDistance), 1),
    elevationGainM: num(session.totalAscent),
    elevationLossM: num(session.totalDescent),
    avgSpeedMps: num(session.enhancedAvgSpeed) ?? num(session.avgSpeed),
    maxSpeedMps: num(session.enhancedMaxSpeed) ?? num(session.maxSpeed),
    avgHeartRate: num(session.avgHeartRate),
    maxHeartRate: num(session.maxHeartRate),
    // Hardlopen: FIT geeft cadans per been, wij tonen stappen per minuut.
    avgCadence: (() => {
      const c = num(session.avgCadence);
      return c !== undefined && sport === "run" ? c * 2 : c;
    })(),
    avgPowerW: num(session.avgPower),
    normalizedPowerW: num(session.normalizedPower),
    calories: num(session.totalCalories),
    streams,
  };
}

/** Vereenvoudigde route als EWKT (voor de PostGIS-kolom), max ~maxPoints punten. */
export function routeEwkt(s: ActivityStreams, maxPoints = 1000): string | undefined {
  if (!s.lat || !s.lng) return undefined;
  const pts: [number, number][] = [];
  for (let i = 0; i < s.lat.length; i++) {
    const la = s.lat[i];
    const ln = s.lng[i];
    if (Number.isFinite(la) && Number.isFinite(ln)) pts.push([ln, la]);
  }
  if (pts.length < 2) return undefined;
  const step = Math.max(1, Math.ceil(pts.length / maxPoints));
  const kept = pts.filter((_, i) => i % step === 0);
  const last = pts[pts.length - 1];
  if (kept[kept.length - 1] !== last) kept.push(last);
  return `SRID=4326;LINESTRING(${kept.map(([x, y]) => `${x} ${y}`).join(",")})`;
}

export function startPointEwkt(s: ActivityStreams): string | undefined {
  if (!s.lat || !s.lng) return undefined;
  for (let i = 0; i < s.lat.length; i++) {
    if (Number.isFinite(s.lat[i]) && Number.isFinite(s.lng[i])) {
      return `SRID=4326;POINT(${s.lng[i]} ${s.lat[i]})`;
    }
  }
  return undefined;
}
