import { expect, test } from "@playwright/test";
import { LIST_USER, login } from "./helpers";

test("Polar koppelen gaat via Polar en komt terug bij Instellingen", async ({ page }) => {
  await login(page, LIST_USER);
  await page.goto("/instellingen");
  await page.getByRole("button", { name: "Polar koppelen" }).click();
  await expect(page).toHaveURL(/\/instellingen\?polar=gekoppeld#koppelingen$/);
  // De nep-Supabase bewaart geen koppeling: dan beweren we ook niet dat het gelukt is.
  await expect(page.getByRole("heading", { name: "Koppelingen" })).toBeVisible();
  await expect(page.getByText("Polar is gekoppeld.")).toHaveCount(0);
});

test("toestemming geweigerd of een vreemde state koppelt niets", async ({ page }) => {
  await login(page, LIST_USER);
  await page.goto("/koppelen/polar?error=access_denied");
  await expect(page.getByText("Je hebt Polar geen toestemming gegeven")).toBeVisible();
  await page.goto("/koppelen/polar?code=e2e-polar-code&state=van-een-ander");
  await expect(page.getByText("Het koppelen duurde te lang")).toBeVisible();
});
