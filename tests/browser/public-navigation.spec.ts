import { expect, test, type Page } from "@playwright/test";

async function primaryNav(page: Page, mobile: boolean) {
  const banner = page.getByRole("banner");
  if (mobile) await banner.getByLabel("Open menu", { exact: true }).click();
  return banner.getByRole("navigation", { name: mobile ? "More navigation" : "Main navigation" });
}

test("homepage links start a campaign, preserve sign-in intent and open pricing", async ({ page, isMobile }) => {
  await page.goto("/");
  const banner = page.getByRole("banner");
  await expect(banner.getByRole("link", { name: "WearBrief home" })).toHaveAttribute("href", "/");
  const next = encodeURIComponent("/brands/dashboard");
  await expect(banner.getByRole("link", { name: "Log in", exact: true })).toHaveAttribute("href", "/login?next=" + next);
  await expect(banner.getByRole("link", { name: "Sign up", exact: true })).toHaveAttribute("href", "/signup?next=" + next);
  const nav = await primaryNav(page, isMobile);
  await expect(nav.getByRole("link")).toHaveText(["Create campaign", "Pricing"]);
  await expect(nav.getByRole("link", { name: "Create campaign" })).toHaveAttribute("href", "/brands/dashboard?new=1");
  await expect(page.locator("main")).toContainText("an image ad, a carousel and a short video");
  await expect(page.locator("main").getByRole("form", { name: "Public ad search" })).toHaveCount(0);
  await expect(page.locator("main").getByRole("region", { name: "Event outfit inspiration" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await nav.getByRole("link", { name: "Pricing", exact: true }).click();
  await expect(page).toHaveURL(url => url.pathname === "/brands/pricing");
  await expect(page.getByRole("article", { name: "Lifetime access" })).toBeVisible();
  const legacy = await page.request.get("/pricing", { maxRedirects: 0 });
  expect(legacy.status()).toBe(308);
  expect(new URL(legacy.headers().location, page.url()).pathname).toBe("/brands/pricing");
});

test("Escape returns focus from the mobile menu to its trigger", async ({ page, isMobile }) => {
  test.skip(!isMobile, "The desktop campaign links are always visible.");
  await page.goto("/");
  const nav = await primaryNav(page, true);
  const pricing = nav.getByRole("link", { name: "Pricing" });
  await pricing.focus();
  await pricing.press("Escape");
  await expect(nav).toBeHidden();
  await expect(page.getByRole("banner").getByLabel("Open menu", { exact: true })).toBeFocused();
});

test.describe("server-rendered homepage navigation", () => {
  test.use({ javaScriptEnabled: false });
  test("pricing opens before client JavaScript runs", async ({ page, isMobile }) => {
    await page.goto("/");
    const nav = await primaryNav(page, isMobile);
    await nav.getByRole("link", { name: "Pricing" }).click();
    await expect(page).toHaveURL(url => url.pathname === "/brands/pricing");
  });
});
