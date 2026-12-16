import { expect, test } from "@playwright/test";
import { login } from "./helpers";

// Kernflows na het inloggen: het menu staat er en de hoofdpagina's laden.
test.describe("navigatie", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("menu is zichtbaar na het inloggen", async ({ page, isMobile }) => {
    const menu = page.getByRole("navigation", { name: isMobile ? "Tabbalk" : "Hoofdmenu" });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("link", { name: "Routes" })).toBeVisible();
  });

  test("hoofdpagina's laden via het menu", async ({ page, isMobile }) => {
    const menu = page.getByRole("navigation", { name: isMobile ? "Tabbalk" : "Hoofdmenu" });

    await menu.getByRole("link", { name: "Routes" }).click();
    await expect(page).toHaveURL(/\/routes$/);
    await expect(page.getByRole("heading", { name: "Routes", level: 1 })).toBeVisible();

    await menu.getByRole("link", { name: isMobile ? "Training" : "Trainingsplan" }).click();
    await expect(page).toHaveURL(/\/trainingsplan$/);
    await expect(page.getByRole("heading", { name: "Trainingsplan", level: 1 })).toBeVisible();

    await menu.getByRole("link", { name: "Activiteiten" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: "Activiteiten", level: 1 })).toBeVisible();
  });

  test("instellingen tonen het profiel", async ({ page }) => {
    await page.goto("/instellingen");
    await expect(page.getByRole("heading", { name: "Instellingen", level: 1 })).toBeVisible();
    await expect(page.getByText("test@rondje.local").first()).toBeVisible();
  });
});

// Regressie: na de schermvullende routeplanner moest de activiteitenlijst weer marges hebben.
test("activiteiten houden marges na de routeplanner", async ({ page, isMobile }) => {
  test.skip(isMobile, "alleen relevant voor de desktop-zijbalk");
  await login(page);
  await page.getByRole("navigation", { name: "Hoofdmenu" }).getByRole("link", { name: "Route plannen" }).click();
  await expect(page).toHaveURL(/\/routes\/plannen/);
  await page.getByRole("navigation", { name: "Hoofdmenu" }).getByRole("link", { name: "Activiteiten" }).click();
  await expect(page.getByRole("heading", { name: "Activiteiten", level: 1 })).toBeVisible();
  const padding = await page.getByRole("heading", { name: "Activiteiten", level: 1 }).evaluate((el) => {
    const main = el.closest("main")!;
    return parseFloat(getComputedStyle(main).paddingLeft);
  });
  expect(padding).toBeGreaterThan(0);
});

test("inzichten laden, ook zonder activiteiten", async ({ page }) => {
  await login(page);
  await page.goto("/inzichten");
  await expect(page.getByRole("heading", { name: "Inzichten", level: 1 })).toBeVisible();
  await expect(page.getByText("Nog geen inzichten")).toBeVisible();
});

// Regressie: de help stond buiten de app-schil, waardoor menu en opmaak wegvielen.
test("help staat in de app met menu en opmaak", async ({ page, isMobile }) => {
  await login(page);
  await page.goto("/help");
  await expect(page.getByRole("heading", { name: "Help", level: 1 })).toBeVisible();
  await expect(page.getByRole("navigation", { name: isMobile ? "Tabbalk" : "Hoofdmenu" })).toBeVisible();
  await page.getByRole("link", { name: /Garmin/ }).first().click();
  await expect(page).toHaveURL(/\/help\/garmin/);
  await expect(page.getByRole("navigation", { name: isMobile ? "Tabbalk" : "Hoofdmenu" })).toBeVisible();
  const padding = await page.locator("article.help-prose").evaluate((el) => {
    const main = el.closest("main")!;
    return parseFloat(getComputedStyle(main).paddingLeft);
  });
  expect(padding).toBeGreaterThan(0);
});
