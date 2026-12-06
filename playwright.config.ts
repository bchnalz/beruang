import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const baseURL = process.env.TEST_BASE_URL ?? "http://localhost:3000";

/**
 * API and UI tests against a running app and a disposable database
 * (DATABASE_URL). CI starts `pnpm start` itself; locally a running
 * `pnpm dev` is reused.
 */
export default defineConfig({
  testDir: "tests",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  globalSetup: "./tests/global-setup.ts",
  use: {
    baseURL,
    trace: "off",
    viewport: { width: 1280, height: 800 },
    // Local sandboxes ship their own Chromium; CI runs `playwright install`.
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  webServer: {
    command: "pnpm start",
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
