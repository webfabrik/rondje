import { AppShell } from "@/components/nav/AppShell";

/**
 * Alle pagina's met app-schil (zijbalk, kopbalk, tabbalk).
 * Login en welkom staan in de groep (kaal) en hebben geen schil.
 *
 * Let op: met cacheComponents houdt Next eerder bezochte pagina's verborgen in de DOM
 * (React Activity). Stuur de layout daarom nooit met CSS als `body:has(.iets)`:
 * dat blijft dan hangen na navigeren. Gebruik route groups of een eigen positionering.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <AppShell>{children}</AppShell>;
}
