import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e-accounts",
  reporter: "list",
  use: { baseURL: "http://localhost:3201", timezoneId: "Asia/Kolkata" },
  webServer: { command: "pnpm exec next start -p 3201", url: "http://localhost:3201", reuseExistingServer: false, timeout: 60_000 },
});
