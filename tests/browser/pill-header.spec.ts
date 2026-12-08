import { expect, test, type Locator } from "@playwright/test";

async function pillBounds(header: Locator) {
  return header.evaluate(el => {
    // The landmark may wrap the rounded surface so its dropdown can overflow.
    const pill = [el, el.firstElementChild].find(node => {
      if (!node) return false;
      const radius = parseFloat(getComputedStyle(node).borderTopLeftRadius);
      return radius >= node.getBoundingClientRect().height / 2 - 1;
    });
    if (!pill) throw new Error("The header has no pill-shaped surface");
    return pill.getBoundingClientRect().toJSON();
  });
}

test("the navigation pill stays usable while scrolling public and inner pages", async ({ page }, info) => {
  const mobile = info.project.name === "mobile";
  if (mobile) await page.setViewportSize({ width: 320, height: 720 });
  for (const path of ["/", "/methodology"]) {
    await page.goto(path);
    const header = page.getByRole("banner");
    const home = header.getByRole("link", { name: "WearBrief home", exact: true });
    await expect(home).toBeVisible();
    await page.evaluate(() => window.scrollTo({ top: 250, behavior: "instant" }));
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
    const initial = await pillBounds(header);
    await page.evaluate(() => window.scrollBy({ top: 200, behavior: "instant" }));
    await expect(home).toBeInViewport({ ratio: 1 });
    const pinned = await pillBounds(header);
    expect(pinned.top).toBeGreaterThanOrEqual(0);
    expect(pinned.top).toBeLessThan(45);
    expect(Math.abs(initial.top - pinned.top)).toBeLessThan(2);
    expect(pinned.left).toBeGreaterThan(0);
    expect(pinned.right).toBeLessThan(await page.evaluate(() => innerWidth));
    const actionsFit = await header.locator("a, button, summary").evaluateAll((controls, bounds) =>
      controls.filter(el => el.checkVisibility()).every(el => {
        const rect = el.getBoundingClientRect();
        return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1;
      }), { left: pinned.left, right: pinned.right });
    expect(actionsFit).toBe(true);
    if (path === "/") {
      await expect(header.getByRole("link", { name: "Log in", exact: true })).toBeInViewport({ ratio: 1 });
      await expect(header.getByRole("link", { name: "Sign up", exact: true })).toBeInViewport({ ratio: 1 });
    }
    if (mobile) {
      await header.getByLabel("Open menu", { exact: true }).click();
      const menu = header.getByRole("navigation", { name: "More navigation" });
      await expect(menu).toBeInViewport();
      const bounds = await menu.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320);
    }
    const nav = header.getByRole("navigation", { name: mobile ? "More navigation" : "Main navigation" });
    await nav.locator("summary").filter({ hasText: "Solutions" }).click();
    await expect(nav.getByRole("link", { name: "For Brands", exact: true })).toHaveAttribute("href", "/brands/dashboard");
    const sample = nav.getByRole("link", { name: "Sample campaign", exact: true });
    await expect(sample).toBeInViewport();
    await sample.click();
    await expect(page).toHaveURL(url => url.pathname === "/brands/demo");
  }
});

test("homepage anchors and the studio walkthrough remain reachable below the header", async ({ page }) => {
  await page.goto("/#home-transform-title");
  const header = page.getByRole("banner");
  const target = page.locator("#home-transform-title");
  await expect(target).toBeInViewport();
  await expect.poll(async () => {
    const heading = await target.boundingBox();
    return heading!.y - (await pillBounds(header)).bottom;
  }).toBeGreaterThanOrEqual(-1);
  const chapter = page.locator("#studio-sequence");
  await page.evaluate(() => document.querySelector("#studio-sequence")!.scrollIntoView({ behavior: "instant" }));
  await expect(chapter).toBeInViewport();
  const home = header.getByRole("link", { name: "WearBrief home", exact: true });
  await expect(home).toBeInViewport({ ratio: 1 });
  await home.click({ trial: true });
});
