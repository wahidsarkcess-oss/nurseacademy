import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against a production build in demo mode.
 * In CI the browsers are installed by the workflow; locally run
 * `npx playwright install chromium` once.
 */
const port = Number(process.env.E2E_PORT ?? 3200);

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [
    // Signs in once per demo account; see tests/e2e/auth.setup.ts.
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, dependencies: ["setup"] },
    { name: "mobile", use: { ...devices["Pixel 7"] }, dependencies: ["setup"] },
  ],
  webServer: {
    command: `npm run start -- --port ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    env: { NURSEACADEMY_FORCE_DEMO: "true", DEMO_SESSION_SECRET: "e2e-only-secret-value-for-tests" },
  },
});
