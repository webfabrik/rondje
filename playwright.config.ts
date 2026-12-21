import { defineConfig, devices } from "@playwright/test";

// Functionele tests (e2e) tegen een productiebuild met een nep-Supabase (e2e/mock-supabase.mjs).
// Bouw eerst met de nep-URL: `npm run build:e2e`, draai dan `npm run test:e2e`.
const MOCK_PORT = 54321;
const APP_PORT = 3100;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${APP_PORT}`,
    trace: "retain-on-failure",
    locale: "nl-NL",
    // Net als de gebruikers. In UTC faalt "handmatig toevoegen" tussen 0:00 en 1:00 Nederlandse tijd (al morgen).
    timezoneId: "Europe/Amsterdam",
    // Lokaal kan een al geïnstalleerde Chromium gebruikt worden (bijv. in een cloudsessie).
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobiel", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: "node e2e/mock-supabase.mjs",
      url: `http://127.0.0.1:${MOCK_PORT}/auth/v1/.well-known/jwks.json`,
      env: { MOCK_SUPABASE_PORT: String(MOCK_PORT) },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `npx next start -p ${APP_PORT} -H 127.0.0.1`,
      url: `http://127.0.0.1:${APP_PORT}/login`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
