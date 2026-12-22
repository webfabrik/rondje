import { expect, test } from "@playwright/test";
import { TEST_USER, login } from "./helpers";

test.describe("inloggen", () => {
  test("niet ingelogd: doorsturen naar /login en na inloggen terug naar de pagina", async ({ page }) => {
    await page.goto("/routes");
    await expect(page).toHaveURL(/\/login\?next=%2Froutes$/);
    await expect(page.getByRole("heading", { name: "Inloggen" })).toBeVisible();
    await page.getByLabel("E-mailadres").fill(TEST_USER.email);
    await page.getByLabel("Wachtwoord").fill(TEST_USER.password);
    await page.getByRole("button", { name: "Inloggen" }).click();
    await expect(page).toHaveURL(/\/routes$/);
    await expect(page.getByRole("heading", { name: "Routes", level: 1 })).toBeVisible();
  });

  test("verkeerd wachtwoord geeft een foutmelding", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("E-mailadres").fill(TEST_USER.email);
    await page.getByLabel("Wachtwoord").fill("fout");
    await page.getByRole("button", { name: "Inloggen" }).click();
    await expect(page.getByText("Inloggen mislukt")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("met juist wachtwoord kom je bij je activiteiten", async ({ page }) => {
    await login(page);
    await expect(page.getByText("Koppel je horloge of fietscomputer")).toBeVisible();
  });

  test("al ingelogd: /login stuurt door naar de app", async ({ page }) => {
    await login(page);
    await page.goto("/login");
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/login?next=%2Froutes");
    await expect(page).toHaveURL(/\/routes$/);
  });

  test("app-manifest en iconen zijn zonder inloggen bereikbaar", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest", { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    const manifest = await res.json();
    expect(manifest.start_url).toBe("/");
    for (const icon of manifest.icons) {
      const img = await request.get(icon.src, { maxRedirects: 0 });
      expect(img.status(), icon.src).toBe(200);
      expect(img.headers()["content-type"]).toBe("image/png");
    }
  });

  test("inloggen met Google brengt je naar de pagina waar je heen wilde", async ({ page }) => {
    await page.goto("/routes");
    await page.getByRole("button", { name: "Doorgaan met Google" }).click();
    await expect(page).toHaveURL(/\/routes$/);
    await expect(page.getByRole("heading", { name: "Routes", level: 1 })).toBeVisible();
  });

  test("Google-adres zonder uitnodiging krijgt uitleg", async ({ page }) => {
    await page.goto("/routes?e2e=niet-uitgenodigd");
    await page.getByRole("button", { name: "Doorgaan met Google" }).click();
    await expect(page).toHaveURL(/\/login\?fout=uitnodiging$/);
    await expect(page.getByText("Dit Google-adres heeft geen uitnodiging")).toBeVisible();
  });

  test("wachtwoord zichtbaar maken", async ({ page }) => {
    await page.goto("/login");
    const veld = page.getByLabel("Wachtwoord");
    await veld.fill("geheim");
    await expect(veld).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Tekens tonen" }).click();
    await expect(veld).toHaveAttribute("type", "text");
    await expect(veld).toHaveValue("geheim");
  });

  test("wachtwoord vergeten verstuurt een resetlink", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Wachtwoord vergeten?" }).click();
    await page.getByLabel("E-mailadres").fill(TEST_USER.email);
    await page.getByRole("button", { name: "Stuur resetlink" }).click();
    await expect(page.getByText("staat er nu een link in je mailbox")).toBeVisible();
  });
});
