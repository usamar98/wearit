import { expect, test } from "@playwright/test";

const solutions = [
  ["For Brands", "/brands/dashboard"],
  ["Sample campaign", "/brands/demo"],
  ["AdRadar", "/adradar"],
  ["Personal Studio", "/personal"],
] as const;

test("Solutions groups four destinations and Pricing can open independently", async ({ page, isMobile }) => {
  await page.goto("/");
  const banner = page.getByRole("banner");
  const wordmark = banner.getByRole("link", { name: "WearBrief home", exact: true });
  await expect(wordmark).toHaveText("WearBrief.");
  await expect(wordmark).toHaveAttribute("href", "/");
  await expect(banner.getByRole("link", { name: "Log in", exact: true })).toHaveAttribute("href", "/login");
  await expect(banner.getByRole("link", { name: "Sign up", exact: true })).toHaveAttribute("href", "/signup");

  const nav = banner.getByRole("navigation", { name: isMobile ? "More navigation" : "Main navigation" });
  const toggle = nav.locator("summary").filter({ hasText: "Solutions" });
  const group = nav.locator("details").filter({ has: page.locator("summary").filter({ hasText: "Solutions" }) });
  for (const [label, path] of solutions.slice(1)) {
    if (isMobile) await banner.getByLabel("Open menu", { exact: true }).click();
    await expect(nav.getByRole("link", { name: "Pricing", exact: true })).toBeVisible();
    await expect(nav.getByRole("link", { name: "For Brands", exact: true })).toHaveCount(0);
    await toggle.press("Enter");
    await expect(group.getByRole("link")).toHaveText(solutions.map(([name]) => name));
    for (const [solution, href] of solutions) {
      await expect(group.getByRole("link", { name: solution, exact: true })).toHaveAttribute("href", href);
    }
    const link = group.getByRole("link", { name: label, exact: true });
    await link.click();
    await expect(page).toHaveURL((url) => url.pathname === path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }

  if (isMobile) await banner.getByLabel("Open menu", { exact: true }).click();
  await expect(nav.getByRole("link", { name: "For Brands", exact: true })).toHaveCount(0);
  await nav.getByRole("link", { name: "Pricing", exact: true }).click();
  await expect(page).toHaveURL(url => url.pathname === "/brands/pricing");
  await expect(page.getByRole("article", { name: "Lifetime access" })).toBeVisible();
  const legacy = await page.request.get("/pricing", { maxRedirects: 0 });
  expect(legacy.status()).toBe(308);
  expect(new URL(legacy.headers().location, page.url()).pathname).toBe("/brands/pricing");
});

test("the Solutions disclosure can be dismissed with Escape or a pointer outside it", async ({ page, isMobile }) => {
  await page.goto("/");
  const banner = page.getByRole("banner");
  if (isMobile) await banner.getByLabel("Open menu", { exact: true }).click();
  const nav = banner.getByRole("navigation", { name: isMobile ? "More navigation" : "Main navigation" });
  const toggle = nav.locator("summary").filter({ hasText: "Solutions" });
  const link = nav.getByRole("link", { name: "Sample campaign", exact: true });
  await toggle.press("Enter");
  await link.focus();
  await link.press("Escape");
  await expect(link).toBeHidden();
  await expect(toggle).toBeFocused();
  await toggle.click();
  await expect(link).toBeVisible();
  // A click between the header and page edge is outside both navigation layers.
  await page.mouse.click(1, 1);
  await expect(link).toBeHidden();
});

test.describe("server-rendered homepage navigation", () => {
  test.use({ javaScriptEnabled: false });
  test("Solutions links work before client JavaScript runs", async ({ page, isMobile }) => {
    await page.goto("/");
    const banner = page.getByRole("banner");
    if (isMobile) await banner.getByLabel("Open menu", { exact: true }).click();
    const nav = banner.getByRole("navigation", { name: isMobile ? "More navigation" : "Main navigation" });
    await nav.locator("summary").filter({ hasText: "Solutions" }).click();
    await nav.getByRole("link", { name: "Personal Studio", exact: true }).click();
    await expect(page).toHaveURL(url => url.pathname === "/personal");
  });
});
