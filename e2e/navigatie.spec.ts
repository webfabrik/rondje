import { expect, test } from "@playwright/test";
import { LIST_USER, login } from "./helpers";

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

    await menu.getByRole("link", { name: "Inzichten" }).click();
    await expect(page).toHaveURL(/\/inzichten$/);
    await expect(page.getByRole("heading", { name: "Inzichten", level: 1 })).toBeVisible();

    if (isMobile) {
      // Trainingsplan staat op mobiel onder "Jij".
      await menu.getByRole("link", { name: "Jij" }).click();
      await expect(page).toHaveURL(/\/jij$/);
      await page.getByRole("navigation", { name: "Jij" }).getByRole("link", { name: /Trainingsplan/ }).click();
    } else {
      await menu.getByRole("link", { name: "Trainingsplan" }).click();
    }
    await expect(page).toHaveURL(/\/trainingsplan$/);
    await expect(page.getByRole("heading", { name: "Trainingsplan", level: 1 })).toBeVisible();
    if (isMobile) await expect(menu.getByRole("link", { name: "Jij" })).toHaveAttribute("aria-current", "page");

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

// Regressie (PR 25): de voortgangstekst wordt server-side gemaakt; een helper uit een
// 'use client'-bestand liet Instellingen crashen voor wie Garmin gekoppeld heeft.
test("instellingen tonen de voortgang van de volledige Garmin-geschiedenis", async ({ page }) => {
  await login(page, LIST_USER);
  await page.goto("/instellingen");
  await expect(page.getByText(/Bezig: 42 activiteiten toegevoegd/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Bezig met importeren/ })).toBeVisible();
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

test("mobiele tabbalk: Activiteiten, Routes, Inzichten en Jij", async ({ page, isMobile }) => {
  test.skip(!isMobile, "tabbalk is alleen op mobiel");
  await login(page);
  const tabs = page.getByRole("navigation", { name: "Tabbalk" }).getByRole("link");
  await expect(tabs).toHaveText(["Activiteiten", "Routes", "Inzichten", "Jij"]);
  await page.getByRole("navigation", { name: "Tabbalk" }).getByRole("link", { name: "Jij" }).click();
  const jij = page.getByRole("navigation", { name: "Jij" });
  for (const name of ["Trainingsplan", "Instellingen", "Help", "Beheer"]) {
    await expect(jij.getByRole("link", { name: new RegExp(name) })).toBeVisible();
  }
  await expect(page.getByRole("button", { name: "Uitloggen" })).toBeVisible();
});

// Regressie: kolommen in de activiteitenlijst verschoven als afstand of stijging ontbrak.
test("activiteitenlijst: cijfers staan in vaste kolommen", async ({ page }) => {
  await login(page, LIST_USER);
  const rows = page.getByTestId("activity-stats");
  await expect(rows).toHaveCount(3);
  // Elke rij heeft dezelfde vier kolommen, ook als een waarde ontbreekt.
  for (let i = 0; i < 3; i++) {
    await expect(rows.nth(i).locator("dt")).toHaveText(["Afstand", "Tijd", i === 0 ? "Snelheid" : "Tempo", "Stijging"]);
  }
  await expect(rows.nth(2).locator("dd").first()).toHaveText("–");
  // De kolommen beginnen in elke rij op dezelfde x-positie.
  const xs = await rows.evaluateAll((els) => els.map((el) => [...el.querySelectorAll("dt")].map((d) => Math.round(d.getBoundingClientRect().left))));
  expect(xs[1]).toEqual(xs[0]);
  expect(xs[2]).toEqual(xs[0]);
});
