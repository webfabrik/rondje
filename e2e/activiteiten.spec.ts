import { expect, test } from "@playwright/test";
import { LIST_USER, login } from "./helpers";
import type { Page } from "@playwright/test";

/** Filterpaneel openklappen (als het nog dicht is). */
async function openFilters(page: Page) {
  const knop = page.getByRole("button", { name: /^Filters/ });
  if ((await knop.getAttribute("aria-expanded")) !== "true") await knop.click();
  await expect(knop).toHaveAttribute("aria-expanded", "true");
}

// Bladeren door activiteiten: filters in de URL, maandkopjes en de tijdlijn.
test.describe("activiteiten bladeren", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, LIST_USER);
  });

  test("lijst is per maand gegroepeerd", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "november 2026", level: 2 })).toBeVisible();
    await expect(page.getByTestId("activity-stats")).toHaveCount(3);
  });

  test("filters zitten achter de Filters-knop", async ({ page }) => {
    await expect(page.getByRole("link", { name: "Hardlopen", exact: true })).toHaveCount(0);
    await openFilters(page);
    await expect(page.getByRole("link", { name: "Hardlopen", exact: true })).toBeVisible();
  });

  test("filteren op sport en label", async ({ page }) => {
    await openFilters(page);
    await page.getByRole("region", { name: "Filters" }).getByRole("link", { name: "Hardlopen", exact: true }).click();
    await expect(page).toHaveURL(/sport=run/);
    await expect(page.getByTestId("activity-stats")).toHaveCount(1);
    await expect(page.getByText("Loopband")).toBeVisible();
    await expect(page.getByText("1 activiteit gevonden")).toBeVisible();

    await page.getByRole("link", { name: "Wis filters" }).first().click();
    await expect(page.getByTestId("activity-stats")).toHaveCount(3);

    await openFilters(page);
    await page.getByRole("link", { name: /Favorieten/ }).click();
    // Het paneel blijft open en de knop telt het actieve filter.
    await expect(page.getByRole("button", { name: /^Filters 1 actief/ })).toHaveAttribute("aria-expanded", "true");
    await expect(page).toHaveURL(/toon=favoriet/);
    await expect(page.getByTestId("activity-stats")).toHaveCount(1);
  });

  test("nog een keer tikken verbergt juist, derde keer zet uit", async ({ page }) => {
    await openFilters(page);
    const filters = page.getByRole("region", { name: "Filters" });
    await filters.getByRole("link", { name: "Hardlopen", exact: true }).click();
    await expect(page).toHaveURL(/sport=run/);
    await expect(page.getByTestId("activity-stats")).toHaveCount(1);
    // "Deze week" blijft staan, ook met een filter (anders verspringt de pagina).
    await expect(page.getByRole("heading", { name: "Deze week" })).toBeVisible();

    await filters.getByRole("link", { name: "Hardlopen", exact: true }).click();
    await expect(page).toHaveURL(/zonder-sport=run/);
    await expect(page.getByTestId("activity-stats")).toHaveCount(2);
    await expect(page.getByText("Loopband")).toHaveCount(0);
    await expect(filters.getByRole("link", { name: "Hardlopen (verborgen)" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Deze week" })).toBeVisible();

    await filters.getByRole("link", { name: "Hardlopen (verborgen)" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId("activity-stats")).toHaveCount(3);
  });

  test("zoeken op naam", async ({ page }) => {
    await page.getByRole("searchbox", { name: "Zoek op naam" }).fill("roeien");
    await page.getByRole("searchbox", { name: "Zoek op naam" }).press("Enter");
    await expect(page).toHaveURL(/q=roeien/);
    await expect(page.getByTestId("activity-stats")).toHaveCount(1);
  });

  test("tijdlijn springt naar een maand", async ({ page, isMobile }) => {
    if (isMobile) await page.getByText("Spring naar maand").click();
    const nav = page.getByRole("navigation", { name: isMobile ? "Tijdlijn (mobiel)" : "Tijdlijn" });
    await nav.getByRole("link", { name: /november 2026: 3 activiteiten/ }).click();
    await expect(page).toHaveURL(/tot=2026-11/);
    await expect(page.getByTestId("activity-stats")).toHaveCount(3);
    if (!isMobile) await expect(nav.getByRole("link", { name: "↑ Naar nieuwste" })).toBeVisible();
  });
});

test("activiteit verwijderen vraagt eerst om bevestiging", async ({ page }) => {
  await login(page, LIST_USER);
  await page.goto("/activiteit/00000000-0000-4000-8000-0000000000a1"); // DETAIL_ID in mock-supabase.mjs
  await page.getByRole("button", { name: "Activiteit verwijderen" }).click();
  const dialog = page.getByRole("dialog", { name: "Activiteit verwijderen" });
  await expect(dialog.getByText(/nooit meer opnieuw op/)).toBeVisible();
  await dialog.getByRole("button", { name: "Annuleren" }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "Activiteit verwijderen" }).click();
  await page.getByRole("dialog", { name: "Activiteit verwijderen" }).getByRole("button", { name: "Verwijderen", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
});
