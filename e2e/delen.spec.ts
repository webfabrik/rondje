import { expect, test } from "@playwright/test";
import { LIST_USER, login } from "./helpers";

// Moeten gelijk zijn aan DETAIL_ID en SHARE_TOKEN in mock-supabase.mjs.
const DETAIL_ID = "00000000-0000-4000-8000-0000000000a1";
const SHARE_TOKEN = "e2e-deel-token";

test.describe("openbare deellink", () => {
  test("werkt zonder in te loggen en toont de activiteit", async ({ page }) => {
    await page.goto(`/deel/${SHARE_TOKEN}`);
    await expect(page).toHaveURL(new RegExp(`/deel/${SHARE_TOKEN}$`)); // geen doorsturen naar /login
    await expect(page.getByRole("heading", { name: "Rondje Noordwijk", level: 1 })).toBeVisible();
    await expect(page.getByText("Lijst Renner")).toBeVisible();
    await expect(page.getByText("75,16")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Hartslagzones" })).toBeVisible();
  });

  test("heeft een linkpreview met het deelkaartje", async ({ request }) => {
    const html = await (await request.get(`/deel/${SHARE_TOKEN}`, { headers: { "user-agent": "WhatsApp/2.23" } })).text();
    expect(html).toContain('property="og:title" content="Rondje Noordwijk · Rondje"');
    expect(html).toMatch(/property="og:image" content="https:\/\/rondje\.webfabrik\.nl\/deel\/e2e-deel-token\/opengraph-image/);
    expect(html).toContain('name="robots" content="noindex, nofollow"');
  });

  for (const [formaat, thema] of [["vierkant", "donker"], ["staand", "donker"], ["liggend", "donker"], ["vierkant", "licht"], ["liggend", "licht"]]) {
    test(`kaartje ${formaat} ${thema} is een PNG`, async ({ request }) => {
      const res = await request.get(`/deel/${SHARE_TOKEN}/kaartje?formaat=${formaat}&thema=${thema}`);
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toBe("image/png");
      expect((await res.body()).length).toBeGreaterThan(10_000);
    });
  }

  test("onbekende link toont niet gevonden", async ({ page }) => {
    await page.goto("/deel/bestaat-niet-12345");
    await expect(page.getByText(/niet gevonden|404|could not be found/i).first()).toBeVisible();
  });
});

test("deelknop maakt een link op de activiteitpagina", async ({ page }) => {
  await login(page, LIST_USER);
  await page.goto(`/activiteit/${DETAIL_ID}`);
  await page.getByRole("button", { name: "Delen" }).click();
  const dialog = page.getByRole("dialog", { name: "Activiteit delen" });
  await dialog.getByRole("button", { name: "Deellink maken" }).click();
  await expect(dialog.getByLabel("Deellink")).toHaveValue(new RegExp(`/deel/${SHARE_TOKEN}$`));
  await expect(dialog.getByRole("img", { name: "Deelkaartje" })).toBeVisible();
  await dialog.getByRole("button", { name: "Story" }).click();
  await expect(dialog.getByRole("link", { name: "Kaartje" })).toHaveAttribute("href", `/deel/${SHARE_TOKEN}/kaartje?formaat=staand&thema=donker`);
  await dialog.getByRole("button", { name: "Licht" }).click();
  await expect(dialog.getByRole("link", { name: "Kaartje" })).toHaveAttribute("href", `/deel/${SHARE_TOKEN}/kaartje?formaat=staand&thema=licht`);
});

test("instellingen hebben een sectie Delen met eigen selectie", async ({ page }) => {
  await login(page);
  await page.goto("/instellingen");
  const sectie = page.locator("#delen");
  await expect(sectie.getByRole("heading", { name: "Delen" })).toBeVisible();
  await sectie.getByRole("radio", { name: "Eigen selectie" }).click();
  await expect(sectie.getByRole("checkbox", { name: "Kaart en route" })).toBeChecked();
  await expect(sectie.getByRole("checkbox", { name: /Start en finish verbergen/ })).not.toBeChecked();
});
