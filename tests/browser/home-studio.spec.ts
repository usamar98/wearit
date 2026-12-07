import { expect, test } from "@playwright/test";

const heroName = "A fashion campaign from one photo.";
const galleryName = "Studio examples";
const samples = [
  ["Outerwear ad", "/brands/demo?example=winter"],
  ["Eveningwear ad", "/brands/demo?example=evening"],
  ["Virtual try-on", "/try-on"],
  ["Motion clip", "/brands/fashion-video-generator"],
] as const;

test("the commercial hero opens both merchant workflows without requesting paid services on load", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const paidRequests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      /^\/api\/(?:brands\/(?:generate|copy|radar|billing\/checkout)|shopping|styling|try-on|billing\/checkout)(?:\/|$)/.test(url.pathname) ||
      /(?:^|\.)(?:fal\.run|scrapecreators\.com|api\.stripe\.com|api\.dataforseo\.com|serpapi\.com|generativelanguage\.googleapis\.com)$/.test(url.hostname)
    ) {
      paidRequests.push(request.method() + " " + url.pathname);
    }
  });
  for (const [label, path] of [
    ["Create Your Campaign", "/brands/campaigns"],
    ["Explore AdRadar", "/adradar"],
  ]) {
    await page.goto("/");
    const hero = page.getByRole("region", { name: heroName });
    const action = hero.getByRole("link", { name: label, exact: true });
    await expect(action).toBeInViewport();
    await expect(action).toHaveAttribute("href", path);
    const links = hero.getByRole("group", { name: galleryName }).getByRole("link");
    await expect(links).toHaveCount(samples.length);
    for (const [index, [sampleName, href]] of samples.entries()) {
      await expect(links.nth(index)).toHaveAccessibleName(sampleName);
      await expect(links.nth(index)).toHaveAttribute("href", href);
    }
    expect(paidRequests).toEqual([]);
    await action.click();
    await expect(page).toHaveURL((url) =>
      url.pathname === path || (url.pathname === "/login" && url.searchParams.get("next") === path),
    );
  }
});

test("source and finished examples flank the headline or sit together on mobile, and change with the selected sample", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const hero = page.getByRole("region", { name: heroName });
  const source = hero.getByLabel("View source photo", { exact: true });
  const result = hero.getByLabel("View studio result", { exact: true });
  const gallery = hero.getByRole("group", { name: galleryName });

  await expect(gallery.getByRole("link", { name: "Outerwear ad" })).toHaveAttribute("aria-current", "true");
  await expect(hero.getByRole("button", { name: "Play examples" })).toBeVisible();
  for (const frame of [source, result]) {
    await expect(frame).toBeVisible();
    await expect.poll(() => frame.locator("img").first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  }
  const [original, output, heading] = await Promise.all([
    source.boundingBox(), result.boundingBox(), hero.getByRole("heading", { level: 1 }).boundingBox(),
  ]);
  expect(original).not.toBeNull();
  expect(output).not.toBeNull();
  expect(heading).not.toBeNull();
  expect(original!.x).toBeLessThan(output!.x);
  if (info.project.name === "mobile") {
    expect(original!.y).toBeGreaterThan(heading!.y + heading!.height);
    expect(output!.y).toBeGreaterThan(heading!.y + heading!.height);
    expect(Math.max(original!.y, output!.y)).toBeLessThan(
      Math.min(original!.y + original!.height, output!.y + output!.height),
    );
  } else {
    const headingCenter = heading!.x + heading!.width / 2;
    expect(original!.x + original!.width / 2).toBeLessThan(headingCenter);
    expect(output!.x + output!.width / 2).toBeGreaterThan(headingCenter);
  }
  const originalSource = await source.locator("img").first().getAttribute("src");
  const originalResult = await result.locator("img").first().getAttribute("src");
  for (const [name, title] of [
    ["Eveningwear ad", "The evening edit"], ["Virtual try-on", "The cardigan fitting"],
  ]) {
    const sample = gallery.getByRole("link", { name, exact: true });
    await sample.click();
    await expect(sample).toHaveAttribute("aria-current", "true");
    await expect(source.locator("img").first()).not.toHaveAttribute("src", originalSource!);
    await expect(result.locator("img").first()).not.toHaveAttribute("src", originalResult!);
    await source.click();
    const dialog = page.getByRole("dialog", { name: title });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(source).toBeFocused();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test("the keyboard opens a studio result, navigates its dialog and returns to the original frame", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const frame = page.getByLabel("View studio result", { exact: true });
  await frame.focus();
  await frame.press("Enter");
  const dialog = page.getByRole("dialog", { name: "The winter edition" });
  await expect(dialog).toBeVisible();
  const close = dialog.getByRole("button", { name: "Close sample" });
  await expect(close).toBeFocused();
  const edit = dialog.getByRole("link", { name: "Edit the winter campaign" });
  await expect(edit).toHaveAttribute("href", "/brands/demo?example=winter");
  await page.keyboard.press("Tab");
  await expect(edit).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(frame).toBeFocused();
  await frame.press("Enter");
  await edit.click();
  await expect(page).toHaveURL(/\/brands\/demo\?example=winter$/);
  await expect(page.getByLabel("Headline", { exact: true })).toHaveValue("The winter edition");
});

test("the motion study loads its five-second clip only on playback", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const downloads: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/brands-examples/motion.webm") downloads.push(request.method());
  });
  await page.goto("/");
  const gallery = page.getByRole("group", { name: galleryName });
  await gallery.getByRole("link", { name: "Motion clip" }).click();
  const frame = page.getByLabel("View studio result", { exact: true });
  await frame.click();
  const dialog = page.getByRole("dialog", { name: "The evening film" });
  const clip = dialog.locator("video");
  await expect(clip).toHaveAttribute("preload", "none");
  await expect(clip).toHaveAttribute("controls", "");
  expect(downloads).toEqual([]);
  await clip.focus();
  await clip.press("Space");
  await expect.poll(() => clip.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0);
  expect(await clip.evaluate((element: HTMLVideoElement) => element.duration)).toBeCloseTo(5, 1);
  expect(downloads.length).toBeGreaterThan(0);
  await dialog.getByRole("button", { name: "Close sample" }).click();
  await expect(dialog).toBeHidden();
  await expect(frame).toBeFocused();
});

test("the hero can pause, resume, and stop rotating after a manual choice", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.clock.install();
  await page.goto("/");
  const gallery = page.getByRole("group", { name: galleryName });
  const first = gallery.getByRole("link", { name: "Outerwear ad" });
  const second = gallery.getByRole("link", { name: "Eveningwear ad" });
  await page.getByRole("button", { name: "Pause examples" }).click();
  await page.clock.fastForward(9_000);
  await expect(first).toHaveAttribute("aria-current", "true");
  await page.getByRole("button", { name: "Play examples" }).click();
  await page.clock.fastForward(8_100);
  await expect(second).toHaveAttribute("aria-current", "true");
  await first.click();
  await page.clock.fastForward(9_000);
  await expect(first).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("button", { name: "Play examples" })).toBeVisible();
});

test.describe("server-rendered studio", () => {
  test.use({ javaScriptEnabled: false });
  test("native comparison controls change the visible garment pair and gallery links open the named sample", async ({ page }) => {
    await page.goto("/");
    const gallery = page.getByRole("region", { name: "Before & after." });
    const knit = gallery.getByRole("radio", { name: "Knitwear" });
    await expect(knit).toBeChecked();
    await expect(gallery.getByRole("img", { name: /buttoned burgundy cardigan/ })).toBeVisible();
    await knit.focus();
    await knit.press("ArrowRight");
    const coat = gallery.getByRole("radio", { name: "Outerwear" });
    await expect(coat).toBeChecked();
    await expect(gallery.getByRole("img", { name: /finished Winter Edition/ })).toBeVisible();
    await expect(gallery.getByRole("img", { name: /buttoned burgundy cardigan/ })).toBeHidden();
    await coat.press("ArrowRight");
    await expect(gallery.getByRole("radio", { name: "Eveningwear" })).toBeChecked();
    await expect(gallery.getByRole("img", { name: /finished Evening Edit/ })).toBeVisible();

    const frames = page.getByRole("group", { name: galleryName });
    for (const [sampleName, href] of samples)
      await expect(frames.getByRole("link", { name: sampleName, exact: true })).toHaveAttribute("href", href);
    const winter = frames.getByRole("link", { name: "Outerwear ad" });
    await winter.click();
    await expect(page).toHaveURL(/\/brands\/demo\?example=winter$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});
