// Snel én precies: vraag de precieze router (BRouter: hoogte, ondergrond, profiel per
// fietssoort). Is die na `afterMs` nog niet klaar, of faalt hij, dan geeft deze router
// het antwoord van de snelle router (OSRM) terug, zodat de gebruiker niet zit te wachten.
// Komt het precieze antwoord later alsnog binnen, dan meldt `onUpgrade` dat, zodat de
// editor het stuk in de cache kan vervangen (hoogteprofiel en ondergrond vullen zich dan aan).
import type { LngLat, PlanProfile } from "../routing.ts";
import { NoRouteError, type Leg, type LegRouter } from "../route-editor.ts";

export interface FallbackOptions {
  /** Hoe lang we op de precieze router wachten voor we de snelle gebruiken (ms). */
  afterMs?: number;
  /** Het precieze stuk kwam later alsnog binnen. */
  onUpgrade?: (a: LngLat, b: LngLat, profile: PlanProfile, leg: Leg) => void;
  /** Maximale tijd voor de precieze router op de achtergrond (ms). */
  maxMs?: number;
}

export function fallbackLegRouter(precise: LegRouter, fast: LegRouter, opts: FallbackOptions = {}): LegRouter {
  const { afterMs = 1200, maxMs = 30000, onUpgrade } = opts;
  return (a, b, profile, signal) =>
    new Promise<Leg>((resolve, reject) => {
      let done = false;
      let fastStarted = false;
      const finish = (leg: Leg) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(leg);
      };
      // De precieze router mag op de achtergrond doorlopen (tot maxMs), ook als de
      // aanvrager afhaakt: het resultaat komt dan via onUpgrade in de cache.
      const ctl = new AbortController();
      const kill = setTimeout(() => ctl.abort(), maxMs);
      const startFast = () => {
        if (fastStarted || done) return;
        fastStarted = true;
        fast(a, b, profile, signal).then(finish, (e) => {
          if (!done) {
            done = true;
            reject(e);
          }
        });
      };
      const timer = setTimeout(startFast, afterMs);
      precise(a, b, profile, ctl.signal).then(
        (leg) => {
          clearTimeout(kill);
          if (done) onUpgrade?.(a, b, profile, leg);
          else finish(leg);
        },
        (e) => {
          clearTimeout(kill);
          if (done) return;
          if (e instanceof NoRouteError) {
            done = true;
            clearTimeout(timer);
            reject(e);
          } else startFast();
        },
      );
    });
}
