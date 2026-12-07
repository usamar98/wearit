import { expect, test } from "@playwright/test";

const heroName = "One product photo. An entire campaign.";
const galleryName = "Campaign sample gallery";

test("the commercial hero opens both merchant workflows without requesting paid services on load", async ({ page }) => {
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
    ["Explore AdRadar", "/brands/intelligence/ads"],
  ]) {
    await page.goto("/");
    const hero = page.getByRole("region", { name: heroName });
    const action = hero.getByRole("link", { name: label, exact: true });
    await expect(action).toBeInViewport();
    await expect(action).toHaveAttribute("href", path);
    await expect(hero.getByRole("group", { name: galleryName }).getByRole("link")).toHaveCount(5);
    expect(paidRequests).toEqual([]);
    await action.click();
    await expect(page).toHaveURL((url) =>
      url.pathname === path || (url.pathname === "/login" && url.searchParams.get("next") === path),
    );
  }
});

test("the keyboard opens a campaign frame, navigates its dialog and returns to the original frame", async ({ page }) => {
  await page.goto("/");
  const gallery = page.getByRole("group", { name: galleryName });
  const frame = gallery.getByRole("link", { name: "View sample: Finished creative" });
  await frame.focus();
  await frame.press("Enter");
  const dialog = page.getByRole("dialog", { name: "The winter edition." });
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

test("the motion study loads its five-second clip only on playback", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const downloads: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/brands-examples/motion.webm") downloads.push(request.method());
  });
  await page.goto("/");
  const gallery = page.getByRole("group", { name: galleryName });
  if (info.project.name === "mobile") {
    await page.getByRole("button", { name: "Scroll campaign studies right" }).click();
    await expect.poll(() => gallery.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  }
  await gallery.getByRole("link", { name: "View sample: Motion preview" }).click();
  const dialog = page.getByRole("dialog", { name: "Five seconds in motion." });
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
  await expect(page.getByRole("group", { name: galleryName }).getByRole("link", { name: "View sample: Motion preview" })).toBeFocused();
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
    const winter = frames.getByRole("link", { name: "View sample: Finished creative" });
    await expect(winter).toHaveAttribute("href", "/brands/demo?example=winter");
    await winter.click();
    await expect(page).toHaveURL(/\/brands\/demo\?example=winter$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});
