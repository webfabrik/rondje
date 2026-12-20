import { expect, test } from "@playwright/test";
import { LIST_USER, login } from "./helpers";

// Inzichten: tabs Fitheid, Cijfers en Plekken, en de links naar de gefilterde lijst.
test.describe("inzichten", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, LIST_USER);
  });

  test("tabs wisselen tussen fitheid, cijfers en plekken", async ({ page }) => {
    await page.goto("/inzichten");
    const tabs = page.getByRole("navigation", { name: "Inzichten" });
    await expect(tabs.getByRole("link", { name: "Fitheid" })).toHaveAttribute("aria-current", "page");

    await tabs.getByRole("link", { name: "Cijfers" }).click();
    await expect(page).toHaveURL(/\/inzichten\/cijfers$/);
    await expect(page.getByRole("heading", { name: "Totalen per sport" })).toBeVisible();

    await tabs.getByRole("link", { name: "Plekken" }).click();
    await expect(page).toHaveURL(/\/inzichten\/plekken$/);
    await expect(page.getByRole("heading", { name: "Je plekken" })).toBeVisible();
    await expect(page.getByText("Noordwijk").first()).toBeVisible();
  });

  test("cijfers per sport, met een link naar de lijst per afstand", async ({ page }) => {
    await page.goto("/inzichten/cijfers?sport=ride");
    await expect(page.getByRole("group", { name: "Sport" }).getByRole("link", { name: /Fietsen/ })).toHaveAttribute("aria-current", "true");
    await page.getByRole("list", { name: "Verdeling afstand" }).getByRole("link", { name: /50–100 km/ }).click();
    await expect(page).toHaveURL(/\/\?sport=ride&afstand=50-100$/);
    await expect(page.getByTestId("activity-stats")).toHaveCount(1);
  });

  test("filter op snelheid en plek staat als chip boven de lijst en is weg te halen", async ({ page }) => {
    await page.goto("/?sport=ride&snelheid=25-30&bij=4.44,52.24,3&plek=Noordwijk");
    const chips = page.getByLabel("Filters vanuit Inzichten");
    await expect(chips.getByRole("link", { name: /25–30 km\/u/ })).toBeVisible();
    await expect(chips.getByRole("link", { name: /Bij Noordwijk/ })).toBeVisible();
    await chips.getByRole("link", { name: /25–30 km\/u/ }).click();
    await expect(page).toHaveURL(/\/\?sport=ride&bij=4\.44%2C52\.24%2C3&plek=Noordwijk$/);
  });
});
