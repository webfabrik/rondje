import { expect, type Page } from "@playwright/test";

// Moet gelijk zijn aan TEST_USER in mock-supabase.mjs.
export const TEST_USER = { email: "test@rondje.local", password: "geheim-wachtwoord" };
// Gebruiker met een paar activiteiten (LIST_USER in mock-supabase.mjs).
export const LIST_USER = { email: "lijst@rondje.local", password: "geheim-wachtwoord" };

export async function login(page: Page, user = TEST_USER) {
  await page.goto("/login");
  await page.getByLabel("E-mailadres").fill(user.email);
  await page.getByLabel("Wachtwoord").fill(user.password);
  await page.getByRole("button", { name: "Inloggen" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Activiteiten" })).toBeVisible();
}
