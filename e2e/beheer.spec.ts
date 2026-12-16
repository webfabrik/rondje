import { expect, test } from "@playwright/test";
import { login } from "./helpers";

// Regressie: na "Inloglink" bij een bestaande gebruiker kwam de groene melding in de rij te staan.
// Die drukte naam en e-mailadres weg en zette de metatekst één woord per regel.
test.describe("beheer", () => {
  test("inloglink-melding staat onder de gebruiker en laat naam en e-mail staan", async ({ page }) => {
    await login(page);
    await page.goto("/beheer");
    await expect(page.getByRole("heading", { name: "Beheer", level: 1 })).toBeVisible();

    const row = page.getByRole("listitem").filter({ hasText: "lijst@rondje.local" });
    await row.getByRole("button", { name: "Inloglink" }).click();

    const melding = row.getByText("Inloglink klaar.");
    await expect(melding).toBeVisible();
    await expect(row.getByRole("textbox")).toHaveValue(/\/auth\/confirm\?token_hash=/);

    const naam = row.getByText("Lijst Renner", { exact: true });
    const email = row.getByText("lijst@rondje.local", { exact: true });
    const meta = row.getByText(/3 activiteiten/);
    await expect(naam).toBeVisible();
    await expect(email).toBeVisible();

    const n = (await naam.boundingBox())!;
    const e = (await email.boundingBox())!;
    const m = (await meta.boundingBox())!;
    const k = (await melding.boundingBox())!;
    // Naam en e-mail hebben gewoon breedte, de metatekst blijft (ongeveer) één of twee regels.
    expect(n.width).toBeGreaterThan(50);
    expect(e.width).toBeGreaterThan(100);
    expect(m.height).toBeLessThan(50);
    // De melding staat onder de gebruikersgegevens, niet ernaast of eroverheen.
    expect(k.y).toBeGreaterThan(m.y + m.height - 1);

    // Sluiten haalt de melding weg.
    await row.getByRole("button", { name: "Sluiten" }).click();
    await expect(melding).toBeHidden();
  });
});

// Regressie (PR 25): de backfill-regel per gebruiker crashte de pagina server-side.
test("beheer toont de voortgang van de volledige Garmin-geschiedenis", async ({ page }) => {
  await login(page);
  await page.goto("/beheer");
  const row = page.getByRole("listitem").filter({ hasText: "lijst@rondje.local" });
  await expect(row.getByText(/Bezig: 42 activiteiten toegevoegd/)).toBeVisible();
});
