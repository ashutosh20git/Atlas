import { defineConfig, devices } from "@playwright/test";

// Runs against a production build: `pnpm test:e2e` builds first.
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: "http://localhost:3200", timezoneId: "Asia/Kolkata" },
  webServer: { command: "pnpm exec next start -p 3200", url: "http://localhost:3200", reuseExistingServer: false, timeout: 60_000 },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } } },
  ],
});
