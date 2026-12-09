import { defineConfig } from "@playwright/test";
const baseURL = process.env.WEARIT_TEST_URL || "http://127.0.0.1:3000";
export default defineConfig({
  testDir: "./tests/browser",
  // Historical product journeys. Keep new browser specs discoverable by default.
  testIgnore: [
    "acquisition", "brand-advanced-controls", "brand-navigation", "brand-onboarding",
    "brand-studio", "brand-tools", "brands-merchant", "brands", "campaign-planner-ai",
    "campaign-planner", "complete-look", "fitting-pair", "garment-crop", "growth-admin",
    "growth", "hero-shopping-links", "home-occasions", "home-studio", "merchant-product-import",
    "micro-campaign", "outfit-watches", "personal-closet", "pill-header", "product-photo-cleanup",
    "public-adradar", "public-navigation", "seasonal-calendar", "share-report", "shop-hero-look",
    "storefront", "studio-scroll", "workspace-dashboard", "workspace-navigation-data", "workspace-transitions",
  ].map(name => `**/${name}.spec.*`),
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
