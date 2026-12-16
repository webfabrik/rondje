// Trainingsplan-logica zonder afhankelijkheden: standaardschema maken en
// geplande trainingen aan activiteiten koppelen. Ook bruikbaar in de latere app.

export type PlanSport = "run" | "ride";
export type WorkoutKind = "easy" | "long" | "tempo" | "interval" | "recovery" | "race" | "rest";

export const KIND_LABEL: Record<WorkoutKind, string> = {
  easy: "Rustig",
  long: "Lange duur",
  tempo: "Tempo",
  interval: "Interval",
  recovery: "Herstel",
  race: "Wedstrijd / doel",
  rest: "Rust",
};

export const KIND_COLOR: Record<WorkoutKind, string> = {
  easy: "bg-green-100 text-green-800",
  long: "bg-blue-100 text-blue-800",
  tempo: "bg-amber-100 text-amber-800",
  interval: "bg-red-100 text-red-800",
  recovery: "bg-zinc-100 text-zinc-700",
  race: "bg-orange-200 text-orange-900",
  rest: "bg-zinc-50 text-zinc-500",
};

export interface NewWorkout {
  date: string; // YYYY-MM-DD
  kind: WorkoutKind;
  title: string;
  distance_m: number | null;
  duration_s: number | null;
  notes: string | null;
}

export interface GenerateInput {
  sport: PlanSport;
  goalDistanceM: number;
  goalDate: string; // YYYY-MM-DD
  startDate: string; // YYYY-MM-DD
  sessionsPerWeek: 3 | 4;
  /** Huidige vorm uit de activiteitengeschiedenis; zonder dit gelden standaardwaarden. */
  current?: Fitness | null;
}

export interface Fitness {
  /** Gemiddelde afstand per week over de laatste 4 weken. */
  weeklyDistanceM: number;
  /** Langste training in de laatste 6 weken. */
  longestM: number;
  /** Gemiddeld aantal trainingen per week over de laatste 4 weken. */
  sessionsPerWeek: number;
  /** Aantal activiteiten in de laatste 8 weken. */
  count: number;
}

// ---------- datums (als YYYY-MM-DD, rekenen in UTC om tijdzoneproblemen te voorkomen)

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Maandag van de week waarin de datum valt. */
export function weekStart(date: string): string {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = zondag
  return addDays(date, -((dow + 6) % 7));
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Kalenderdag van een tijdstip in Nederland. */
export function localDate(iso: string, timeZone = "Europe/Amsterdam"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(iso),
  );
}

// ---------- standaardschema

const round = (m: number, step: number) => Math.max(step, Math.round(m / step) * step);

/** Langste training in de piekweek, afhankelijk van de doelafstand. */
function peakLong(sport: PlanSport, goal: number): number {
  if (sport === "ride") return goal * 0.9;
  if (goal <= 10_000) return goal * 1.1;
  if (goal <= 21_100) return goal * 0.95;
  return Math.min(goal * 0.75, 32_000);
}

/** Startwaarde van de lange training: je huidige langste (met geschiedenis) of een standaardwaarde. */
function startLong(sport: PlanSport, goal: number, current: Fitness | null | undefined): number {
  const peak = peakLong(sport, goal);
  const defaultStart = Math.min(peak * 0.6, sport === "run" ? Math.max(goal * 0.5, 5_000) : goal * 0.5);
  return current && current.count >= 3 && current.longestM > 0 ? Math.min(current.longestM, peak * 0.9) : defaultStart;
}

/** Minimaal aantal weken voorbereiding per doelafstand, ook als je vorm al goed is. */
function minWeeks(sport: PlanSport, goal: number): number {
  if (sport === "ride") return goal <= 100_000 ? 8 : 10;
  if (goal <= 5_000) return 6;
  if (goal <= 10_000) return 8;
  if (goal <= 21_100) return 10;
  return 14;
}

export interface SuggestDateInput {
  sport: PlanSport;
  goalDistanceM: number;
  startDate: string; // YYYY-MM-DD
  current?: Fitness | null;
}

/**
 * Richtdatum als er geen doeldatum is opgegeven: zoveel weken als nodig om met ~10% per week
 * (en elke 4e week wat lichter) van je huidige langste training naar de piek te komen, plus
 * twee weken afbouwen. Valt op een zondag, minimaal een paar weken en hoogstens 30 weken.
 */
export function suggestGoalDate(input: SuggestDateInput): string {
  const { sport, goalDistanceM: goal, startDate } = input;
  if (!(goal > 0)) throw new Error("Doelafstand ontbreekt");
  const peak = peakLong(sport, goal);
  const base = Math.max(startLong(sport, goal, input.current), peak * 0.5);
  const growth = peak > base ? Math.ceil(Math.log(peak / base) / Math.log(1.1)) : 0;
  const withLight = Math.ceil((growth * 4) / 3); // elke 4e week lichter
  const weeks = Math.min(30, Math.max(minWeeks(sport, goal), withLight + 2));
  return addDays(weekStart(startDate), (weeks - 1) * 7 + 6);
}

/**
 * Eenvoudige opbouw naar een doel: elke week een lange training die oploopt,
 * elke 4e week wat lichter, de laatste twee weken afbouwen en op de doeldag
 * de wedstrijd of tocht. Bedoeld als startpunt dat je daarna zelf aanpast.
 */
export function generatePlan(input: GenerateInput): NewWorkout[] {
  const { sport, goalDistanceM: goal, goalDate, startDate } = input;
  if (!(goal > 0)) throw new Error("Doelafstand ontbreekt");
  if (daysBetween(startDate, goalDate) < 7) throw new Error("Doeldatum moet minstens een week na de startdatum liggen");

  const step = sport === "run" ? 500 : 5_000;
  const firstWeek = weekStart(startDate);
  const weeks = Math.min(30, Math.floor(daysBetween(firstWeek, weekStart(goalDate)) / 7) + 1);
  const peak = peakLong(sport, goal);
  // Met geschiedenis: begin bij je huidige langste training (niet boven 90% van de piek).
  const start = startLong(sport, goal, input.current);
  const buildWeeks = Math.max(1, weeks - 2); // laatste twee weken: afbouwen

  const out: NewWorkout[] = [];
  const add = (w: NewWorkout) => {
    if (w.date >= startDate && w.date <= goalDate) out.push(w);
  };

  for (let i = 0; i < weeks; i++) {
    const mon = addDays(firstWeek, i * 7);
    const isRaceWeek = i === weeks - 1;
    const isTaper = i === weeks - 2 && weeks > 2;
    let long = buildWeeks > 1 ? start + ((peak - start) * Math.min(i, buildWeeks - 1)) / (buildWeeks - 1) : peak;
    // Niet sneller opbouwen dan ongeveer 10% per week.
    long = Math.min(long, Math.max(start, peak * 0.5) * 1.1 ** i);
    if (!isTaper && !isRaceWeek && i % 4 === 3) long *= 0.8; // lichtere week
    if (isTaper) long = peak * 0.6;
    if (isRaceWeek) long = peak * 0.4;

    const quality: WorkoutKind = i % 2 === 0 ? "interval" : "tempo";
    const lightWeek = i % 4 === 3 || isTaper || isRaceWeek;

    if (sport === "run") {
      add(workout(addDays(mon, 1), "easy", round(long * 0.5, step), "Rustige duurloop, je kunt nog praten."));
      add(
        workout(
          addDays(mon, 3),
          quality,
          round(long * 0.5, step),
          quality === "interval"
            ? lightWeek
              ? "Inlopen, 4×400 m vlot met 1,5 min dribbelen, uitlopen."
              : "Inlopen, 6×800 m op 5 km-tempo met 2 min dribbelen, uitlopen."
            : "Inlopen, 20–30 min op drempeltempo (comfortabel hard), uitlopen.",
        ),
      );
      if (input.sessionsPerWeek === 4 && !isRaceWeek)
        add(workout(addDays(mon, 5), "recovery", round(long * 0.35, step), "Kort en heel rustig."));
    } else {
      add(
        workout(
          addDays(mon, 1),
          quality,
          round(long * 0.35, step),
          quality === "interval"
            ? lightWeek
              ? "Inrijden, 3×4 min hard met 4 min rustig, uitrijden."
              : "Inrijden, 5×4 min hard met 4 min rustig, uitrijden."
            : "Inrijden, 2×15 min tempo (stevig, nog net vol te houden), uitrijden.",
        ),
      );
      add(workout(addDays(mon, 3), "easy", round(long * 0.4, step), "Rustige rit, souplesse en hoge cadans."));
      if (input.sessionsPerWeek === 4 && !isRaceWeek)
        add(workout(addDays(mon, 4), "recovery", round(long * 0.25, step), "Korte herstelrit, heel licht."));
    }

    const sunday = addDays(mon, 6);
    if (isRaceWeek) {
      add({
        ...workout(goalDate, "race", goal, "Doel! Rustig beginnen, gelijkmatig verdelen."),
        title: KIND_LABEL.race,
      });
    } else {
      add(
        workout(sport === "ride" ? addDays(mon, 5) : sunday, "long", round(long, step), "Lange duur in rustig tempo."),
      );
    }
  }

  // Dubbele datums kunnen ontstaan rond de doeldag; houd per dag de belangrijkste.
  const prio: Record<WorkoutKind, number> = { race: 0, long: 1, interval: 2, tempo: 3, easy: 4, recovery: 5, rest: 6 };
  const byDate = new Map<string, NewWorkout>();
  for (const w of out) {
    const cur = byDate.get(w.date);
    if (!cur || prio[w.kind] < prio[cur.kind]) byDate.set(w.date, w);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function workout(date: string, kind: WorkoutKind, distance_m: number, notes: string): NewWorkout {
  return { date, kind, title: KIND_LABEL[kind], distance_m, duration_s: null, notes };
}

// ---------- huidige vorm uit de geschiedenis

export interface HistoryActivity {
  sport: string;
  start_time: string;
  distance_m: number | null;
}

/** Huidige vorm voor één sport, uitgaande van de activiteiten van de laatste 8 weken. */
export function fitnessFromHistory(activities: HistoryActivity[], sport: PlanSport, today: string): Fitness {
  const recent = activities.filter((a) => {
    if (a.sport !== sport || !a.distance_m) return false;
    const ago = daysBetween(localDate(a.start_time), today);
    return ago >= 0 && ago < 56;
  });
  const daysAgo = (a: HistoryActivity) => daysBetween(localDate(a.start_time), today);
  const last4 = recent.filter((a) => daysAgo(a) < 28);
  const last6 = recent.filter((a) => daysAgo(a) < 42);
  return {
    weeklyDistanceM: last4.reduce((s, a) => s + (a.distance_m ?? 0), 0) / 4,
    longestM: Math.max(0, ...last6.map((a) => a.distance_m ?? 0)),
    sessionsPerWeek: last4.length / 4,
    count: recent.length,
  };
}

/** Aantal trainingen per week om voor te stellen: wat je nu doet, maar minstens 3 en hoogstens 4. */
export function suggestedSessions(f: Fitness | null | undefined): 3 | 4 {
  return f && f.sessionsPerWeek >= 3.5 ? 4 : 3;
}

// ---------- routes bij trainingen

export interface RouteOption {
  id: string;
  name: string;
  sport: string;
  distance_m: number | null;
}

/** Opgeslagen routes van dezelfde sport, de best passende afstand eerst. */
export function routesByFit<R extends RouteOption>(routes: R[], sport: PlanSport, distanceM: number | null): R[] {
  const same = routes.filter((r) => r.sport === sport && r.distance_m);
  if (!distanceM) return same;
  return [...same].sort((a, b) => Math.abs(a.distance_m! - distanceM) - Math.abs(b.distance_m! - distanceM));
}

/** Route die binnen 15% van de geplande afstand ligt, of null. */
export function suggestRoute<R extends RouteOption>(routes: R[], sport: PlanSport, distanceM: number | null): R | null {
  if (!distanceM) return null;
  const best = routesByFit(routes, sport, distanceM)[0];
  return best && Math.abs(best.distance_m! - distanceM) <= distanceM * 0.15 ? best : null;
}

// ---------- koppelen aan activiteiten

export interface MatchableWorkout {
  id: string;
  date: string;
  kind: WorkoutKind;
  activity_id: string | null;
}
export interface MatchableActivity {
  id: string;
  sport: string;
  start_time: string;
}

/**
 * Koppelt geplande trainingen aan activiteiten: eerst handmatige koppelingen,
 * daarna per dag de eerste nog vrije activiteit van dezelfde sport.
 */
export function matchWorkouts<A extends MatchableActivity>(
  workouts: MatchableWorkout[],
  activities: A[],
  sport: PlanSport,
): Map<string, A> {
  const result = new Map<string, A>();
  const used = new Set<string>();
  const byId = new Map(activities.map((a) => [a.id, a]));
  for (const w of workouts) {
    const a = w.activity_id ? byId.get(w.activity_id) : undefined;
    if (a) {
      result.set(w.id, a);
      used.add(a.id);
    }
  }
  const sorted = [...activities].sort((a, b) => a.start_time.localeCompare(b.start_time));
  for (const w of workouts) {
    if (result.has(w.id) || w.kind === "rest" || w.activity_id) continue;
    const a = sorted.find((x) => !used.has(x.id) && x.sport === sport && localDate(x.start_time) === w.date);
    if (a) {
      result.set(w.id, a);
      used.add(a.id);
    }
  }
  return result;
}

/** "di 5 jan" (met jaar als dat afwijkt van dit jaar). */
export function formatDay(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const sameYear = d.getUTCFullYear() === new Date().getUTCFullYear();
  return d.toLocaleDateString("nl-NL", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });
}
