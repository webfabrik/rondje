import { expect, test } from "@playwright/test";
import { TEST_USER, login } from "./helpers";

test.describe("inloggen", () => {
  test("niet ingelogd: elke pagina stuurt door naar /login", async ({ page }) => {
    await page.goto("/routes");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "Inloggen" })).toBeVisible();
  });

  test("verkeerd wachtwoord geeft een foutmelding", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("E-mailadres").fill(TEST_USER.email);
    await page.getByLabel("Wachtwoord").fill("fout");
    await page.getByRole("button", { name: "Inloggen" }).click();
    await expect(page.getByText("Inloggen mislukt")).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("met juist wachtwoord kom je bij je activiteiten", async ({ page }) => {
    await login(page);
    await expect(page.getByText("Koppel je Garmin")).toBeVisible();
  });

  test("wachtwoord vergeten verstuurt een resetlink", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Wachtwoord vergeten?" }).click();
    await page.getByLabel("E-mailadres").fill(TEST_USER.email);
    await page.getByRole("button", { name: "Stuur resetlink" }).click();
    await expect(page.getByText("staat er nu een link in je mailbox")).toBeVisible();
  });
});
