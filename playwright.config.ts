import { defineConfig } from "@playwright/test";
const baseURL = process.env.WEARIT_TEST_URL || "http://127.0.0.1:3000";
export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  timeout: 60_000,
  reporter: "list",
  use: {
    baseURL,
    channel: process.env.WEARIT_BROWSER_CHANNEL || "chrome",
    headless: true,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 960 } } },
    {
      name: "mobile",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 1,
      },
    },
  ],
});
