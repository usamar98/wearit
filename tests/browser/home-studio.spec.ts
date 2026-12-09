import { expect, test } from "@playwright/test";
import sharp from "sharp";

test("the hero platform strip displays its eleven brand marks in color", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const strip = page.getByRole("region", { name: "Advertising platforms" });
  const items = strip.getByRole("listitem");
  await expect(items).toHaveText([
    "Facebook", "Instagram", "TikTok", "YouTube", "Pinterest", "Google Search",
    "Amazon", "Snapchat", "Reddit", "LinkedIn", "Microsoft Bing",
  ]);
  for (const item of await items.all()) {
    const icon = await item.locator("svg").screenshot();
    const pixels = await sharp(icon).removeAlpha().raw().toBuffer();
    let colored = 0;
    for (let i = 0; i < pixels.length; i += 3) {
      const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
      if (Math.max(r, g, b) - Math.min(r, g, b) > 60) colored++;
    }
    expect(colored, await item.innerText()).toBeGreaterThan(6);
  }
});

const heroName = "A fashion campaign from one photo.";
const samples = [
  ["Winter campaign ad", "/brands/dashboard?new=1"],
  ["Evening campaign ad", "/brands/dashboard?new=1"],
  ["On-model blazer", "/brands/dashboard?new=1"],
  ["Five-second fashion film", "/brands/dashboard?new=1"],
  ["Menswear campaign ad", "/brands/dashboard?new=1"],
] as const;

test("the commercial hero opens the campaign and its walkthrough without requesting paid services on load", async ({ page }) => {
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
    ["Create campaign", "/brands/dashboard?new=1"],
    ["See how it works", "#campaign-builder"],
  ]) {
    await page.goto("/");
    const hero = page.getByRole("region", { name: heroName });
    const action = hero.getByRole("link", { name: label, exact: true });
    await expect(action).toBeInViewport();
    await expect(action).toHaveAttribute("href", path);
    const results = hero.getByRole("region", { name: "Studio results" });
    for (const [sampleName, href] of samples) {
      await expect(results.getByRole("link", { name: sampleName, exact: true }).first()).toHaveAttribute("href", href);
    }
    expect(paidRequests).toEqual([]);
    await action.click();
    await expect(page).toHaveURL((url) =>
      url.hash === path || url.pathname + url.search === path || (url.pathname === "/login" && url.searchParams.get("next") === path),
    );
  }
});

test("both walls show multiple examples around the copy and move in opposite directions", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const hero = page.getByRole("region", { name: heroName });
  const source = hero.getByRole("region", { name: "Source photos" });
  const result = hero.getByRole("region", { name: "Studio results" });
  await expect(hero.getByRole("button")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await result.scrollIntoViewIfNeeded();
  const readWalls = () => Promise.all([source, result].map((rail) =>
    rail.evaluate((el) => {
      const bounds = el.getBoundingClientRect();
      const links = Array.from(el.querySelectorAll("a"), a => a.getBoundingClientRect())
        .filter(box => box.width > 0 && box.height > 0);
      const visible = links.filter(box => box.bottom > bounds.top + 18 && box.top < bounds.bottom - 18 &&
        box.right > bounds.left && box.left < bounds.right);
      return {
        columns: new Set(visible.map(box => Math.round(box.left))).size,
        count: visible.length,
        top: links[0].top - bounds.top,
      };
    }),
  ));
  const before = await readWalls();
  for (const rail of before) {
    expect(rail.columns).toBe(info.project.name === "mobile" ? 1 : 2);
    expect(rail.count).toBeGreaterThan(1);
  }
  await expect.poll(async () => {
    const [left, right] = await readWalls();
    return left.top < before[0].top - 2 && right.top > before[1].top + 2;
  }).toBe(true);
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
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  const hit = await result.evaluate((wall) => {
    for (const link of wall.querySelectorAll("a")) {
      const box = link.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      if (box.width && box.height && document.elementFromPoint(x, y)?.closest("a") === link)
        return { x, y, href: link.getAttribute("href")! };
    }
    throw new Error("No result card could be clicked in the visible wall");
  });
  await page.mouse.click(hit.x, hit.y);
  const preview = page.getByRole("dialog");
  await expect(preview).toBeVisible();
  await expect(preview.getByRole("link")).toHaveAttribute("href", hit.href);
});

test("the keyboard opens a studio result, navigates its dialog and returns to the original frame", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const frame = page.getByRole("region", { name: "Studio results" }).getByRole("link", { name: "Winter campaign ad", exact: true }).first();
  await frame.focus();
  await frame.press("Enter");
  const dialog = page.getByRole("dialog", { name: "The winter edition" });
  await expect(dialog).toBeVisible();
  const close = dialog.getByRole("button", { name: "Close sample" });
  await expect(close).toBeFocused();
  const edit = dialog.getByRole("link", { name: "Create campaign", exact: true });
  await expect(edit).toHaveAttribute("href", "/brands/dashboard?new=1");
  await page.keyboard.press("Tab");
  await expect(edit).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(frame).toBeFocused();
  await frame.press("Enter");
  await edit.click();
  await expect(page).toHaveURL(url => (url.pathname === "/brands/dashboard" && url.searchParams.get("new") === "1") || (url.pathname === "/login" && url.searchParams.get("next") === "/brands/dashboard?new=1"));
});

test("with reduced motion the five-second clip loads only on playback in the dialog", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const downloads: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/brands-examples/motion.webm") downloads.push(request.method());
  });
  await page.goto("/");
  const frame = page.getByRole("region", { name: "Studio results" }).getByRole("link", { name: "Five-second fashion film", exact: true }).first();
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

test("a visible film plays silently inside the moving results wall", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const results = page.getByRole("region", { name: "Studio results" });
  await results.scrollIntoViewIfNeeded();
  // Move through a full gallery cycle quickly enough to observe the visible film on both layouts.
  await results.evaluate(wall => wall.getAnimations({ subtree: true }).forEach(a => a.updatePlaybackRate(4)));
  await expect.poll(() => results.evaluate(wall => {
    const bounds = wall.getBoundingClientRect();
    return Array.from(wall.querySelectorAll("video")).some(clip => {
      const frame = clip.getBoundingClientRect();
      return frame.bottom > Math.max(0, bounds.top) + 10 && frame.top < Math.min(innerHeight, bounds.bottom) - 10 &&
        clip.muted && clip.loop && !clip.controls && !clip.paused && clip.currentTime > 0;
    });
  }), { timeout: 20_000 }).toBe(true);
});

test("reduced-motion walls stay still and the source opens its matching preview", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const hero = page.getByRole("region", { name: heroName });
  await page.evaluate(() => document.fonts.ready);
  for (const label of ["Source photos", "Studio results"]) {
    const rail = hero.getByRole("region", { name: label });
    expect(await rail.evaluate(el => el.getAnimations({ subtree: true }).filter(a => a.playState === "running").length)).toBe(0);
    const duplicates = rail.locator('[aria-hidden="true"] a, a[aria-hidden="true"]');
    for (const duplicate of await duplicates.all())
      await expect(duplicate).toHaveAttribute("tabindex", "-1");
  }
  const source = hero.getByRole("region", { name: "Source photos" }).getByRole("link", { name: "Camel coat editorial", exact: true }).first();
  await source.click();
  const dialog = page.getByRole("dialog", { name: "The winter edition" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Create campaign", exact: true })).toHaveAttribute("href", "/brands/dashboard?new=1");
  await page.keyboard.press("Escape");
  await expect(source).toBeFocused();
});

test.describe("server-rendered studio", () => {
  test.use({ javaScriptEnabled: false, reducedMotion: "reduce" });
  test("native comparison controls change the visible garment pair and gallery links open the campaign workflow", async ({ page }) => {
    await page.goto("/");
    const gallery = page.getByRole("region", { name: "Before & after." });
    const knit = gallery.getByRole("radio", { name: "Knitwear" });
    await expect(knit).toBeChecked();
    await expect(gallery.getByRole("img", { name: /wearing the same striped knit sweater/ })).toBeVisible();
    await knit.focus();
    await knit.press("ArrowRight");
    const coat = gallery.getByRole("radio", { name: "Outerwear" });
    await expect(coat).toBeChecked();
    await expect(gallery.getByRole("img", { name: /finished Winter Edition/ })).toBeVisible();
    await expect(gallery.getByRole("img", { name: /wearing the same striped knit sweater/ })).toBeHidden();
    await coat.press("ArrowRight");
    await expect(gallery.getByRole("radio", { name: "Eveningwear" })).toBeChecked();
    await expect(gallery.getByRole("img", { name: /finished Evening Edit/ })).toBeVisible();

    const frames = page.getByRole("region", { name: "Studio results" });
    for (const [sampleName, href] of samples)
      await expect(frames.getByRole("link", { name: sampleName, exact: true }).first()).toHaveAttribute("href", href);
    const winter = frames.getByRole("link", { name: "Winter campaign ad", exact: true }).first();
    await winter.click();
    await expect(page).toHaveURL(url => (url.pathname === "/brands/dashboard" && url.searchParams.get("new") === "1") || (url.pathname === "/login" && url.searchParams.get("next") === "/brands/dashboard?new=1"));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});
