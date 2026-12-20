import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const port = 3000;
// A fresh data folder per run so leftovers from earlier local runs never leak into specs.
// Stored in the environment so Playwright worker processes reuse the same folder.
process.env.SDS_E2E_DATA_DIR ??= fs.mkdtempSync(path.join(os.tmpdir(), "sds-e2e-"));

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  // Run the production build: npm run build first.
  webServer: {
    command: "npm run start",
    url: `http://localhost:${port}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    // Test-only editor sign-in (AC-16) and a throwaway data folder so e2e never touches real data.
    env: { SDS_E2E_AUTH: "1", SDS_DATA_DIR: process.env.SDS_E2E_DATA_DIR },
  },
});
