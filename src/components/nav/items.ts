// Navigatie op één plek. Desktop: zijbalk links. Mobiel: tabbalk onderin (max. 4 tabs).
import {
  Activity,
  CalendarDays,
  ChartNoAxesCombined,
  LifeBuoy,
  MapPinned,
  Route,
  Settings,
  ShieldCheck,
  User,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Welke paden deze knop actief maken. */
  match: (path: string) => boolean;
}

const isActivities = (p: string) => p === "/" || p.startsWith("/activiteit");
const isInsights = (p: string) => p.startsWith("/inzichten");

export const SIDEBAR_MAIN: NavItem[] = [
  { href: "/", label: "Activiteiten", icon: Activity, match: isActivities },
  { href: "/inzichten", label: "Inzichten", icon: ChartNoAxesCombined, match: isInsights },
  {
    href: "/routes",
    label: "Routes",
    icon: Route,
    match: (p) => p.startsWith("/routes") && !p.startsWith("/routes/plannen"),
  },
  { href: "/routes/plannen", label: "Route plannen", icon: MapPinned, match: (p) => p.startsWith("/routes/plannen") },
  { href: "/trainingsplan", label: "Trainingsplan", icon: CalendarDays, match: (p) => p.startsWith("/trainingsplan") },
];

export const SIDEBAR_ACCOUNT: NavItem[] = [
  { href: "/instellingen", label: "Instellingen", icon: Settings, match: (p) => p.startsWith("/instellingen") },
  { href: "/help", label: "Help", icon: LifeBuoy, match: (p) => p.startsWith("/help") },
];
export const ADMIN_ITEM: NavItem = {
  href: "/beheer",
  label: "Beheer",
  icon: ShieldCheck,
  match: (p) => p.startsWith("/beheer"),
};

export const TABS: NavItem[] = [
  // Inzichten heeft geen eigen tab (max. 4); bereikbaar vanaf de activiteitenpagina.
  { href: "/", label: "Activiteiten", icon: Activity, match: (p) => isActivities(p) || isInsights(p) },
  { href: "/routes", label: "Routes", icon: Route, match: (p) => p.startsWith("/routes") },
  { href: "/trainingsplan", label: "Training", icon: CalendarDays, match: (p) => p.startsWith("/trainingsplan") },
  {
    href: "/instellingen",
    label: "Jij",
    icon: User,
    match: (p) => p.startsWith("/instellingen") || p.startsWith("/beheer") || p.startsWith("/help"),
  },
];

export type NavSet = "main" | "account" | "account-admin" | "tabs";
export const NAV_SETS: Record<NavSet, NavItem[]> = {
  main: SIDEBAR_MAIN,
  account: SIDEBAR_ACCOUNT,
  "account-admin": [...SIDEBAR_ACCOUNT, ADMIN_ITEM],
  tabs: TABS,
};
