import { expect, test } from "@playwright/test";
import { LIST_USER, login } from "./helpers";

// Handmatig een activiteit toevoegen via het plusje in de kopbalk/zijbalk.
test.describe("handmatig toevoegen", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, LIST_USER);
  });

  test("sportschoolactiviteit toevoegen", async ({ page }) => {
    await page.getByRole("link", { name: "Activiteit toevoegen" }).click();
    await expect(page).toHaveURL(/\/activiteit\/nieuw$/);
    await expect(page.getByRole("heading", { name: "Activiteit toevoegen" })).toBeVisible();

    await page.getByText("Krachttraining", { exact: true }).click();
    // Binnensport: geen route of hoogtemeters.
    await expect(page.getByRole("link", { name: "Route tekenen" })).toHaveCount(0);
    await expect(page.getByLabel("Hoogtemeters")).toHaveCount(0);

    // Zonder duur: melding, niets opgeslagen.
    await page.getByRole("button", { name: "Activiteit opslaan" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Vul in" })).toContainText("hoe lang");

    await page.getByLabel("Minuten").fill("45");
    await page.getByLabel("Calorieën").fill("320");
    await page.getByLabel("Notitie").fill("Benen en core");
    const request = page.waitForRequest((r) => r.url().includes("/rpc/create_manual_activity"));
    await page.getByRole("button", { name: "Activiteit opslaan" }).click();
    const p = (await request).postDataJSON().p;
    expect(p).toMatchObject({ sport: "other", sub_sport: "strengthTraining", name: "Krachttraining", elapsed_time_s: 2700, calories: 320, note: "Benen en core" });
    await expect(page).toHaveURL(/\/activiteit\/00000000-0000-4000-8000-0000000000a1$/);
  });

  test("buitensport kan een route tekenen", async ({ page }) => {
    await page.goto("/activiteit/nieuw");
    await page.getByText("Fietsen", { exact: true }).click();
    await page.getByLabel("Afstand (km)").fill("42,5");
    await page.getByRole("link", { name: "Route tekenen" }).click();
    await expect(page).toHaveURL(/\/routes\/plannen\?voor=activiteit&sport=ride/);
    await expect(page.getByRole("button", { name: "Route gebruiken" }).first()).toBeAttached();
  });
});
