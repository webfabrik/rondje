"use client";

import { useState, useTransition } from "react";
import { Star } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { setActivityLabels, type EventType } from "@/lib/api";

/** Favoriet (ster) en soort (training, wedstrijd, evenement) zelf zetten op de activiteitpagina. */
export function ActivityLabels({
  activityId,
  favorite: initialFavorite,
  eventType: initialEventType,
}: {
  activityId: string;
  favorite: boolean;
  eventType: EventType | null;
}) {
  const [favorite, setFavorite] = useState(initialFavorite);
  const [eventType, setEventType] = useState<EventType | null>(initialEventType);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function save(next: { favorite?: boolean; event_type?: EventType | null }, undo: () => void) {
    setError(null);
    start(async () => {
      try {
        await setActivityLabels(createClient(), activityId, next);
      } catch {
        undo();
        setError("Opslaan lukte niet.");
      }
    });
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className={`btn btn-ghost ${favorite ? "text-amber-600" : ""}`}
        aria-pressed={favorite}
        disabled={pending}
        title={favorite ? "Favoriet: klik om weg te halen" : "Markeer als favoriet"}
        onClick={() => {
          const prev = favorite;
          setFavorite(!prev);
          save({ favorite: !prev }, () => setFavorite(prev));
        }}
      >
        <Star className={`size-4 ${favorite ? "fill-current" : ""}`} aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">Favoriet</span>
      </button>
      <label className="sr-only" htmlFor="soort-activiteit">
        Soort activiteit
      </label>
      <select
        id="soort-activiteit"
        className="input w-auto py-2"
        value={eventType ?? ""}
        disabled={pending}
        onChange={(e) => {
          const prev = eventType;
          const next = (e.target.value || null) as EventType | null;
          setEventType(next);
          save({ event_type: next }, () => setEventType(prev));
        }}
      >
        <option value="">Training</option>
        <option value="race">Wedstrijd</option>
        <option value="event">Evenement</option>
      </select>
      {error && (
        <span role="alert" className="text-sm text-red-700">
          {error}
        </span>
      )}
    </div>
  );
}
