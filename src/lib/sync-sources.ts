// Bronnen waar activiteiten vandaan komen. Nieuwe connectors (zie docs/connectors.md)
// komen hier bij, zodat het sync-icoon en de lijst op de Jij-pagina ze vanzelf meenemen.

export interface SyncSource {
  label: string;
  /** Kun je deze bron met "Nu ophalen" bijwerken? (Strava was een eenmalige import.) */
  syncNow: boolean;
  /** Hoe vaak de bron vanzelf wordt opgehaald, voor de uitleg. */
  schedule?: string;
}

export const SYNC_SOURCES: Record<string, SyncSource> = {
  garmin: { label: "Garmin", syncNow: true, schedule: "automatisch elke 10 minuten" },
  polar: { label: "Polar", syncNow: true, schedule: "automatisch elke 15 minuten" },
  wahoo: { label: "Wahoo", syncNow: true, schedule: "nieuwe ritten meldt Wahoo zelf" },
  strava: { label: "Strava", syncNow: false },
};

export function sourceLabel(provider: string): string {
  return SYNC_SOURCES[provider]?.label ?? provider;
}

export function canSyncNow(provider: string): boolean {
  return SYNC_SOURCES[provider]?.syncNow ?? false;
}
