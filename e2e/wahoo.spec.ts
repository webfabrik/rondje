import { expect, test } from "@playwright/test";
import { LIST_USER, login } from "./helpers";

test("terug van Wahoo: gelukt, geweigerd of een vreemde state", async ({ page }) => {
  await login(page, LIST_USER);
  await page.goto("/koppelen/wahoo?code=e2e-wahoo-code&state=e2e-state");
  await expect(page).toHaveURL(/\/instellingen\?wahoo=gekoppeld#koppelingen$/);
  await expect(page.getByText("Wahoo is gekoppeld.")).toBeVisible();
  await page.goto("/koppelen/wahoo?error=access_denied");
  await expect(page.getByText("Je hebt Wahoo geen toestemming gegeven")).toBeVisible();
  await page.goto("/koppelen/wahoo?code=e2e-wahoo-code&state=van-een-ander");
  await expect(page.getByText("Het koppelen duurde te lang")).toBeVisible();
  await page.goto("/koppelen/wahoo");
  await expect(page).toHaveURL(/wahoo=verlopen/);
});

test("ontkoppelen vraagt eerst wat er met de ritten moet gebeuren", async ({ page }) => {
  await login(page, LIST_USER);
  await page.goto("/instellingen");
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/wahoo-sync") && r.method() === "POST") sent.push(r.postData() ?? "");
  });
  await page.getByRole("button", { name: "Koppeling verwijderen" }).last().click();
  await page.getByRole("button", { name: "Annuleren" }).click();
  await page.getByRole("button", { name: "Koppeling verwijderen" }).last().click();
  await page.getByRole("button", { name: "Ook wissen" }).click();
  await expect(page.getByRole("button", { name: "Ook wissen" })).toHaveCount(0);
  expect(sent.map((b) => JSON.parse(b))).toEqual([{ mode: "disconnect", wipe: true }]);
});

test("onbekende bron bestaat niet", async ({ page }) => {
  await login(page, LIST_USER);
  expect((await page.request.get("/koppelen/iets-anders")).status()).toBe(404);
});
