import { expect, test } from "@playwright/test";

const destinations = [
  ["For Brands", "/brands"],
  ["Sample campaign", "/brands/demo"],
  ["AdRadar", "/adradar"],
  ["Business pricing", "/brands/pricing"],
  ["Personal WearBrief", "/personal"],
] as const;

test("the shared public header opens each named page and keeps personal pricing separate", async ({ page }, info) => {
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

  await page.getByRole("link", { name: "Personal pricing", exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/pricing");
});
