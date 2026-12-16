import { expect, test } from "@playwright/test";

// Regressie: de linkpreview van WhatsApp opende de uitnodigingslink en verbruikte zo het eenmalige token.
// Nu verzilvert /auth/confirm het token pas na een klik op de knop.
const link = (type: string, token: string) => `/auth/confirm?token_hash=${token}&type=${type}&next=%2Fwelkom`;
const unique = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

test.describe("uitnodigings- en herstellinks", () => {
  test("een linkpreview (GET) maakt de uitnodiging niet ongeldig", async ({ page, request }) => {
    const url = link("invite", `e2e-invite-${unique()}`);
    // Zoals de crawler van WhatsApp: gewoon de pagina ophalen, zonder te klikken.
    const preview = await request.get(url, { maxRedirects: 0 });
    expect(preview.status()).toBe(200);
    expect(await preview.text()).toContain("Account activeren");

    await page.goto(url);
    await expect(page.getByRole("heading", { name: "Je bent uitgenodigd" })).toBeVisible();
    await page.getByRole("button", { name: "Account activeren" }).click();
    await expect(page).toHaveURL(/\/welkom$/);
    await expect(page.getByRole("heading", { name: "Welkom bij Rondje" })).toBeVisible();
  });

  test("herstellink: knop leidt naar nieuw wachtwoord kiezen", async ({ page }) => {
    await page.goto(link("recovery", `e2e-recovery-${unique()}`));
    await expect(page.getByRole("heading", { name: "Nieuw wachtwoord kiezen" })).toBeVisible();
    await page.getByRole("button", { name: "Verder naar nieuw wachtwoord" }).click();
    await expect(page).toHaveURL(/\/welkom$/);
    await page.getByLabel("Wachtwoord").fill("nieuw-wachtwoord-123");
    await page.getByRole("button", { name: "Aan de slag" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: "Activiteiten", level: 1 })).toBeVisible();
  });

  test("een link werkt maar één keer en geeft daarna een duidelijke melding", async ({ page, context }) => {
    const url = link("invite", `e2e-invite-${unique()}`);
    await page.goto(url);
    await page.getByRole("button", { name: "Account activeren" }).click();
    await expect(page).toHaveURL(/\/welkom$/);

    await context.clearCookies();
    await page.goto(url);
    await page.getByRole("button", { name: "Account activeren" }).click();
    await expect(page.getByText("Deze link is verlopen of al gebruikt")).toBeVisible();
    await expect(page.getByRole("link", { name: "Naar inloggen" })).toBeVisible();
  });

  test("onvolledige link", async ({ page }) => {
    await page.goto("/auth/confirm?type=invite");
    await expect(page.getByRole("heading", { name: "Link niet compleet" })).toBeVisible();
  });
});
