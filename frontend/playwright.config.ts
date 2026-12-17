import { defineConfig, devices } from "@playwright/test";

const APP_URL = process.env.E2E_BASE_URL ?? "http://localhost:8081";

/**
 * E2E tests against the Expo web build (see e2e/README.md).
 * The backend (Spring Boot + PostgreSQL + Redis) must already be running on
 * E2E_API_URL (default http://localhost:8080/api); Playwright only starts the
 * Expo web dev server.
 */
export default defineConfig({
  testDir: "./e2e",
  // Tests share one backend; one worker keeps runs deterministic and easy to read.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: APP_URL,
    locale: "fr-FR",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "mobile-chromium",
      // Chromium with a phone-sized viewport: the app is designed for mobile.
      use: { ...devices["Pixel 7"], browserName: "chromium" },
      testIgnore: /screens\.spec\.ts/,
    },
    {
      // GYM-194: captures of every main screen on every iPhone size, with a fake backend
      // (e2e/support/mockApi.ts), so it runs without Spring Boot: npx playwright test --project=iphone-screens
      name: "iphone-screens",
      testMatch: /screens\.spec\.ts/,
      use: { browserName: "chromium" },
    },
  ],
  webServer: {
    command: "npx expo start --web --port 8081",
    url: APP_URL,
    reuseExistingServer: true,
    // First Metro web bundle can take a while.
    timeout: 180_000,
    env: { CI: "1", BROWSER: "none" },
  },
});
