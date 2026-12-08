import { expect, test } from "@playwright/test";

const destinations = [
  ["For Brands", "/brands"],
  ["Sample campaign", "/brands/demo"],
  ["AdRadar", "/adradar"],
  ["Personal Studio", "/personal"],
  ["Pricing", "/brands/pricing"],
] as const;

test("the shared public header opens each named page and finishes on current pricing", async ({ page }, info) => {
  await page.goto("/");
  const banner = page.getByRole("banner");
  const wordmark = banner.getByRole("link", { name: "WearBrief home", exact: true });
  await expect(wordmark).toHaveText("WearBrief.");
  await expect(wordmark).toHaveAttribute("href", "/");
  await expect(banner.getByRole("link", { name: "Log in", exact: true })).toHaveAttribute("href", "/login");
  await expect(banner.getByRole("link", { name: "Sign up", exact: true })).toHaveAttribute("href", "/signup");

  for (const [label, path] of destinations) {
    const mobile = info.project.name === "mobile";
    if (mobile) await banner.getByLabel("Open menu", { exact: true }).click();
    const nav = banner.getByRole("navigation", { name: mobile ? "More navigation" : "Main navigation" });
    await expect(nav.getByRole("link")).toHaveText(destinations.map(([name]) => name));
    const link = nav.getByRole("link", { name: label, exact: true });
    await expect(link).toHaveAttribute("href", path);
    await link.click();
    await expect(page).toHaveURL((url) => url.pathname === path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }

  await expect(page.getByRole("article", { name: "Lifetime access" })).toBeVisible();
  const legacy = await page.request.get("/pricing", { maxRedirects: 0 });
  expect(legacy.status()).toBe(308);
  expect(new URL(legacy.headers().location, page.url()).pathname).toBe("/brands/pricing");
});
