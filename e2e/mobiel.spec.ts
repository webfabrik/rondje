import { expect, test } from "@playwright/test";
import { LIST_USER, login } from "./helpers";

// Regressie: routeplanner een tweede keer openen (kopbalk, dan via Jij) gaf "This page couldn't load".
// Next houdt de eerste planner verborgen in de DOM; bij terugkeer was de nieuwe kaart nog niet geladen.
test("routeplanner kan opnieuw geopend worden", async ({ page, isMobile }) => {
  const fouten: string[] = [];
  page.on("pageerror", (e) => fouten.push(e.message));
  await login(page);
  const openPlanner = async () => {
    if (isMobile) await page.getByRole("banner").getByRole("link", { name: "Route plannen" }).click();
    else await page.getByRole("navigation", { name: "Hoofdmenu" }).getByRole("link", { name: "Route plannen" }).click();
    await expect(page).toHaveURL(/\/routes\/plannen/);
  };
  await openPlanner();
  await page.waitForTimeout(1000);
  if (isMobile) {
    await page.getByRole("navigation", { name: "Tabbalk" }).getByRole("link", { name: "Jij" }).click();
    await page.getByRole("navigation", { name: "Jij" }).getByRole("link", { name: /Route plannen/ }).click();
  } else {
    await page.getByRole("navigation", { name: "Hoofdmenu" }).getByRole("link", { name: "Activiteiten" }).click();
    await openPlanner();
  }
  await expect(page).toHaveURL(/\/routes\/plannen/);
  await page.waitForTimeout(1500);
  await expect(page.getByText(/couldn.t load/i)).toHaveCount(0);
  expect(fouten).toEqual([]);
});

// Regressie: de tabel op de Garmin-hulppagina maakte de pagina op mobiel te breed.
test("help-pagina's zijn niet breder dan het scherm", async ({ page, isMobile }) => {
  test.skip(!isMobile, "alleen op mobiel");
  await login(page);
  for (const pad of ["/help", "/help/garmin", "/help/activiteiten", "/help/account", "/help/delen", "/help/inzichten"]) {
    await page.goto(pad);
    const [breed, scherm] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(breed, pad).toBeLessThanOrEqual(scherm);
  }
});

test("ophalen zit als icoon in de kopbalk en op de Jij-pagina", async ({ page, isMobile }) => {
  await login(page, LIST_USER);
  // De oude regel "Garmin opgehaald … automatisch elke 10 minuten" boven de lijst is weg.
  await expect(page.getByText(/automatisch elke 10 minuten/)).toHaveCount(0);
  const plek = isMobile ? page.getByRole("banner") : page.locator("aside");
  await plek.getByRole("button", { name: "Nu ophalen" }).click();
  await expect(page.getByRole("status").filter({ hasText: "2 nieuwe activiteiten opgehaald" })).toBeVisible();

  await page.goto("/jij");
  const bronnen = page.getByRole("region", { name: "Synchroniseren" });
  await expect(bronnen.getByText("Garmin", { exact: true })).toBeVisible();
  await expect(bronnen.getByText(/automatisch elke 10 minuten/)).toBeVisible();
  await bronnen.getByRole("button", { name: "Nu ophalen" }).click();
  await expect(bronnen.getByText("2 nieuwe activiteiten opgehaald")).toBeVisible();
});

test("zonder koppeling geen ophaal-icoon", async ({ page }) => {
  await login(page);
  await expect(page.getByRole("button", { name: "Nu ophalen" })).toHaveCount(0);
});
