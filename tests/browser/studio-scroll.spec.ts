import { expect, test, type Locator, type Page } from "@playwright/test";

const chapters = ["On the model", "The collection", "Art direction", "The details"];

async function openSequence(page: Page) {
  await page.goto("/");
  const sequence = page.locator("#studio-sequence");
  await expect(sequence).toBeAttached();
  await expect(page.locator('section[aria-labelledby="studio-home-title"] ~ #campaign-builder + #studio-sequence')).toHaveCount(1);
  await expect(sequence.locator("[data-studio-step]")).toHaveCount(chapters.length);
  return sequence;
}

async function scrub(sequence: Locator, progress: number) {
  await sequence.evaluate(async (section, fraction) => {
    const stage = section.querySelector<HTMLElement>("[data-scroll-stage]")!;
    const top = scrollY + section.getBoundingClientRect().top;
    window.scrollTo({ top: top + (section.getBoundingClientRect().height - stage.clientHeight) * fraction, behavior: "instant" });
    // Scroll events and the component's animation frame must both have run.
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }, progress);
}

async function checkStackedExamples(page: Page) {
  const sequence = await openSequence(page);
  const stage = sequence.locator("[data-scroll-stage]");
  await expect.poll(() => stage.evaluate(el => getComputedStyle(el).position)).not.toBe("sticky");
  let previousTop = -1;
  for (const [index, title] of chapters.entries()) {
    const chapter = sequence.locator(`[data-studio-step="${index}"]`);
    const heading = chapter.getByRole("heading", { name: title, exact: true });
    await heading.scrollIntoViewIfNeeded();
    await expect(heading).toBeInViewport();
    const top = await heading.evaluate(el => el.getBoundingClientRect().top + scrollY);
    expect(top).toBeGreaterThan(previousTop);
    previousTop = top;
    const board = chapter.locator("[data-demo-board]");
    await board.scrollIntoViewIfNeeded();
    await expect(board).toBeInViewport({ ratio: 0.5 });
    await expect.poll(() => board.evaluate(el =>
      [...el.querySelectorAll("img")].some(image => image.alt && image.complete && image.naturalWidth > 0),
    )).toBe(true);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  const create = sequence.getByRole("link", { name: "Create campaign", exact: true });
  await expect(create).toHaveAttribute("href", "/brands/dashboard?new=1");
  await create.scrollIntoViewIfNeeded();
  await expect(create).toBeInViewport();
  await create.click();
  await expect(page).toHaveURL(url => (url.pathname === "/brands/dashboard" && url.searchParams.get("new") === "1") || (url.pathname === "/login" && url.searchParams.get("next") === "/brands/dashboard?new=1"));
}

test("native scrolling advances and reverses the pinned studio examples", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  if (info.project.name === "mobile") {
    await checkStackedExamples(page);
    return;
  }
  const sequence = await openSequence(page);
  const stage = sequence.locator("[data-scroll-stage]");
  await expect.poll(() => stage.evaluate(el => getComputedStyle(el).position)).toBe("sticky");
  const skip = sequence.getByRole("link", { name: "Skip studio walkthrough" });
  await skip.focus();
  await skip.press("Enter");
  await expect(page).toHaveURL(/#transformations$/);
  await expect(page.locator("#transformations")).toBeInViewport();
  await page.evaluate(() => document.fonts.ready);
  const title = sequence.locator("[data-title-half]");
  await expect(title).toHaveText(["From a garment photo.", "To a full campaign."]);
  const titleGap = () => title.evaluateAll(([left, right]) =>
    right.getBoundingClientRect().left - left.getBoundingClientRect().right);
  await scrub(sequence, 0.01);
  await expect(sequence).toHaveAttribute("data-active-step", "intro");
  const closedGap = await titleGap();
  await scrub(sequence, 0.08);
  await expect.poll(titleGap).toBeGreaterThan(closedGap + 8);
  const positions = [0.23, 0.42, 0.61, 0.8];
  for (const index of [0, 1, 2, 3, 1]) {
    await scrub(sequence, positions[index]);
    await expect(sequence).toHaveAttribute("data-active-step", String(index));
    const chapter = sequence.locator(`[data-studio-step="${index}"]`);
    const heading = chapter.getByRole("heading", { name: chapters[index], exact: true });
    const board = chapter.locator("[data-demo-board]");
    await expect(heading).toBeInViewport();
    await expect(board).toBeInViewport({ ratio: 0.75 });
    const copy = await heading.boundingBox();
    const art = await board.boundingBox();
    expect(art!.x).toBeGreaterThan(copy!.x + copy!.width - 1);
    const pinnedTop = await stage.evaluate(el => el.getBoundingClientRect().top);
    expect(Math.abs(pinnedTop)).toBeLessThanOrEqual(1);
  }
  const batch = sequence.locator('[data-demo-board="1"]');
  await scrub(sequence, 0.33);
  await expect(batch.getByText("0 of 3 ready")).toBeVisible();
  await scrub(sequence, 0.45);
  await expect(batch.getByText("3 of 3 ready")).toBeVisible();
  await scrub(sequence, 0.33);
  await expect(batch.getByText("0 of 3 ready")).toBeVisible();
  await scrub(sequence, 0.99);
  await expect(sequence).toHaveAttribute("data-active-step", "outro");
  await expect.poll(async () => Math.abs(await titleGap() - closedGap)).toBeLessThan(8);
  const create = sequence.getByRole("link", { name: "Create campaign", exact: true });
  await expect(create).toBeInViewport();
  await create.click();
  await expect(page).toHaveURL(url => (url.pathname === "/brands/dashboard" && url.searchParams.get("new") === "1") || (url.pathname === "/login" && url.searchParams.get("next") === "/brands/dashboard?new=1"));
});

test("reduced motion lays out all four examples in normal reading order", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await checkStackedExamples(page);
});

test.describe("server-rendered scroll story", () => {
  test.use({ javaScriptEnabled: false, reducedMotion: "no-preference" });
  test("the examples and campaign link work with JavaScript disabled", async ({ page }) => {
    await checkStackedExamples(page);
  });
});
