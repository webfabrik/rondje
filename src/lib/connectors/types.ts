/**
 * Connector-opzet: elke bron (Garmin, later Wahoo, Polar, ...) implementeert
 * deze interface en vertaalt zijn data naar het eigen activiteitenformaat.
 */

export type Sport = "run" | "ride" | "walk" | "hike" | "swim" | "other";

/** Eigen, bron-onafhankelijk activiteitenformaat (spiegelt public.activities). */
export interface NormalizedActivity {
  sourceId: string;
  sport: Sport;
  subSport?: string;
  name?: string;
  startTime: Date;
  timezone?: string;
  elapsedTimeS?: number;
  movingTimeS?: number;
  distanceM?: number;
  elevationGainM?: number;
  elevationLossM?: number;
  avgSpeedMps?: number;
  maxSpeedMps?: number;
  avgHeartRate?: number;
  maxHeartRate?: number;
  avgCadence?: number;
  avgPowerW?: number;
  normalizedPowerW?: number;
  calories?: number;
  streams?: ActivityStreams;
  rawFile?: { format: "fit" | "gpx" | "tcx" | "json"; data: Uint8Array };
  /** Bron-specifieke velden die (nog) niet in het formaat passen. */
  extra?: Record<string, unknown>;
}

/** Tijdreeksen, arrays van gelijke lengte (spiegelt public.activity_streams). */
export interface ActivityStreams {
  timeS: number[];
  lat?: number[];
  lng?: number[];
  altitudeM?: number[];
  distanceM?: number[];
  speedMps?: number[];
  heartRate?: number[];
  cadence?: number[];
  powerW?: number[];
  temperatureC?: number[];
}

export interface SyncResult {
  activities: NormalizedActivity[];
  /** Bron-specifieke voortgang, wordt opgeslagen in connections.sync_cursor. */
  nextCursor: Record<string, unknown>;
}

export interface Connector {
  /** Moet overeenkomen met public.providers.id */
  providerId: string;
  /** Haal nieuwe activiteiten op sinds de vorige cursor. */
  fetchNew(secret: string, cursor: Record<string, unknown>): Promise<SyncResult>;
}
