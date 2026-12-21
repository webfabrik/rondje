import { expect, test } from "@playwright/test";
import { MAIL_CODE, NEW_USER, TEST_USER, login } from "./helpers";

test.describe("inloggen", () => {
  test("niet ingelogd: doorsturen naar /login en na inloggen terug naar de pagina", async ({ page }) => {
    await page.goto("/routes");
    await expect(page).toHaveURL(/\/login\?next=%2Froutes$/);
    await expect(page.getByRole("heading", { name: "Inloggen" })).toBeVisible();
    await page.getByRole("button", { name: "Ik gebruik een wachtwoord" }).click();
    await page.getByLabel("E-mailadres").fill(TEST_USER.email);
    await page.getByLabel("Wachtwoord").fill(TEST_USER.password);
    await page.getByRole("button", { name: "Inloggen" }).click();
    await expect(page).toHaveURL(/\/routes$/);
    await expect(page.getByRole("heading", { name: "Routes", level: 1 })).toBeVisible();
  });

  test("verkeerd wachtwoord geeft een foutmelding", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Ik gebruik een wachtwoord" }).click();
    await page.getByLabel("E-mailadres").fill(TEST_USER.email);
    await page.getByLabel("Wachtwoord").fill("fout");
    await page.getByRole("button", { name: "Inloggen" }).click();
    await expect(page.getByText("Inloggen mislukt")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("met juist wachtwoord kom je bij je activiteiten", async ({ page }) => {
    await login(page);
    await expect(page.getByText("Koppel je Garmin")).toBeVisible();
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

  test("inloggen met de code uit de mail, en terug naar de pagina", async ({ page }) => {
    await page.goto("/routes");
    await page.getByLabel("E-mailadres").fill(TEST_USER.email);
    await page.getByRole("button", { name: "Mail me een inloglink" }).click();
    await expect(page.getByRole("heading", { name: "Kijk in je mail" })).toBeVisible();
    await page.getByLabel("Code uit de mail").fill("000000");
    await page.getByRole("button", { name: "Inloggen" }).click();
    await expect(page.getByText("Deze code klopt niet of is verlopen")).toBeVisible();
    await page.getByLabel("Code uit de mail").fill(`${MAIL_CODE.slice(0, 3)} ${MAIL_CODE.slice(3)}`);
    await page.getByRole("button", { name: "Inloggen" }).click();
    await expect(page).toHaveURL(/\/routes$/);
  });

  test("onbekend adres krijgt hetzelfde te zien als een bekend adres", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("E-mailadres").fill("onbekend@rondje.local");
    await page.getByRole("button", { name: "Mail me een inloglink" }).click();
    await expect(page.getByRole("heading", { name: "Kijk in je mail" })).toBeVisible();
    await page.getByRole("button", { name: "Stuur opnieuw" }).click();
    await expect(page.getByText("Opnieuw verstuurd")).toBeVisible();
    await page.getByRole("button", { name: "Ander e-mailadres" }).click();
    await expect(page.getByLabel("E-mailadres")).toBeVisible();
  });

  test("eerste keer: bron kiezen, gegevens overslaan, klaar zonder wachtwoord", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("E-mailadres").fill(NEW_USER.email);
    await page.getByRole("button", { name: "Mail me een inloglink" }).click();
    await page.getByLabel("Code uit de mail").fill(MAIL_CODE);
    await page.getByRole("button", { name: "Inloggen" }).click();
    await expect(page).toHaveURL(/\/welkom$/);
    await page.getByRole("radio", { name: /Garmin Connect/ }).check();
    await expect(page.getByPlaceholder("Garmin API-sleutel plakken")).toBeVisible();
    await page.getByRole("radio", { name: /Nog geen koppeling/ }).check();
    await page.getByRole("button", { name: "Verder" }).click();
    await expect(page.getByLabel("Naam")).toBeVisible();
    await expect(page.getByLabel(/Wachtwoord/)).toHaveCount(0);
    const saved = page.waitForRequest((r) => r.url().includes("/auth/v1/user") && r.method() === "PUT");
    await page.getByRole("button", { name: "Klaar" }).click();
    expect((await saved).postDataJSON().data).toEqual({ setup_done: true });
    await expect(page).toHaveURL(/\/$/);
  });

  test("wachtwoord zichtbaar maken", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Ik gebruik een wachtwoord" }).click();
    const veld = page.getByLabel("Wachtwoord");
    await veld.fill("geheim");
    await expect(veld).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Tekens tonen" }).click();
    await expect(veld).toHaveAttribute("type", "text");
    await expect(veld).toHaveValue("geheim");
  });
});
