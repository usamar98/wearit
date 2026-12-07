import { expect, test } from "@playwright/test";
import { evergreenLooks, seasonalLooks } from "../../src/lib/event-looks";

const featuredLooks = [
  "Christmas dinner",
  "New Year’s Eve party",
  "Garden wedding",
  "Cocktail party",
  "Birthday dinner",
];

const holidayPieces = new Map([
  ["Christmas dinner", [/burgundy velvet dress/i, /forest.green sweater/i]],
  ["New Year’s Eve party", [/champagne sequin.*dress/i, /midnight.blue dinner jacket/i]],
]);

test("event looks rotate automatically and the shopper can pause and resume", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/");
  const carousel = page.getByRole("region", { name: "Event outfit inspiration" });
  const slide = carousel.getByRole("group");
  const pause = carousel.getByRole("button", { name: "Pause slideshow" });
  const play = carousel.getByRole("button", { name: "Play slideshow" });
  await carousel.scrollIntoViewIfNeeded();
  await expect(pause).toBeVisible();
  const original = await slide.getAttribute("aria-label");
  await page.clock.fastForward(8_000);
  await expect(slide).not.toHaveAttribute("aria-label", original!);

  await pause.click();
  // Move off the photograph so hover alone cannot keep this test paused.
  await page.mouse.move(0, 0);
  await expect(play).toBeVisible();
  const paused = await slide.getAttribute("aria-label");
  await page.clock.fastForward(21_000);
  await expect(slide).toHaveAttribute("aria-label", paused!);
  await play.click();
  await page.mouse.move(0, 0);
  await expect(pause).toBeVisible();
  await page.clock.fastForward(8_000);
  await expect(slide).not.toHaveAttribute("aria-label", paused!);
});

test("reduced motion keeps the opening look still and every event photo is browsable", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.goto("/");
  const carousel = page.getByRole("region", { name: "Event outfit inspiration" });
  const slide = carousel.getByRole("group");
  await carousel.scrollIntoViewIfNeeded();
  await expect(
    carousel.getByRole("button", { name: "Play slideshow" }),
  ).toBeVisible();
  const original = await slide.getAttribute("aria-label");
  await page.clock.fastForward(15_000);
  await expect(slide).toHaveAttribute("aria-label", original!);

  const total = await carousel.getByRole("group", { includeHidden: true }).count();
  expect([5, 6]).toContain(total);
  const visited = new Set<string>();
  const catalog = [...evergreenLooks, ...Object.values(seasonalLooks)];
  for (let index = 0; index < total; index++) {
    const image = slide.getByRole("img");
    await expect(image).toHaveAccessibleName(/\bwoman\b/i);
    await expect(image).toHaveAccessibleName(/\bman\b/i);
    await expect
      .poll(() =>
        image.evaluate((node) => (node as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
    const caption = carousel.getByRole("button", { name: /See styling notes for/ });
    const name = (await caption.innerText()).trim();
    await expect(slide).toHaveAccessibleName(`${index + 1} of ${total}, ${name}`);
    const shop = carousel.getByRole("button", { name: "Shop this look", exact: true });
    await expect(shop).toBeVisible();
    const expectedLook = catalog.find((look) => look.name === name);
    expect(expectedLook, name).toBeDefined();
    await expect(shop).toHaveAttribute("value", expectedLook!.id);
    visited.add(name);
    const outfits = holidayPieces.get(name);
    if (outfits) {
      const alt = await image.getAttribute("alt");
      await caption.click();
      const notes = page.getByRole("dialog", { name, exact: true });
      await expect(notes.getByRole("img")).toHaveAccessibleName(alt!);
      for (const piece of outfits) {
        await expect(notes.getByRole("link", { name: piece })).toHaveAttribute("href", /^\/discover\?q=/);
      }
      await notes.getByRole("button", { name: "Close styling notes" }).click();
    }
    await carousel.getByRole("button", { name: "Next editorial look" }).click();
  }
  await expect(slide).toHaveAttribute("aria-label", original!);
  expect(visited.size).toBe(total);
  for (const name of featuredLooks) expect(visited.has(name), name).toBe(true);
});

test("start a free outfit plan with the homepage budget", async ({ page }) => {
  const paid: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      /\/api\/(shopping|styling|try-on)(?:[/?]|$)/.test(request.url())
    ) {
      paid.push(request.url());
    }
  });
  await page.goto("/");
  await page.getByLabel("My outfit budget (USD)").fill("85.50");
  await page.getByRole("button", { name: "Plan my outfit" }).click();
  await expect(page).toHaveURL(/\/builder\?budget=85\.50$/);
  await expect(page.getByLabel("Maximum budget")).toHaveValue("85.5");
  await expect(
    page.getByRole("button", { name: "Add missing piece" }),
  ).toBeVisible();
  expect(paid).toEqual([]);
});

test.describe("homepage content without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the personal carousel leads with the next calendar occasion and opens its planner without JavaScript", async ({
    page,
  }) => {
    const response = await page.goto("/");
    const carousel = page.getByRole("region", { name: "Event outfit inspiration" });
    await page.locator("summary").filter({ hasText: "Occasion calendar & invitation outfits" }).click();
    const calendar = page.getByRole("region", { name: "Upcoming occasions." });
    const date = await calendar.locator("time").first().getAttribute("datetime");
    await expect(carousel.locator("time")).toHaveAttribute("datetime", date!);
    const active = carousel.getByRole("group");
    await expect(active).toHaveAccessibleName(/^1 of \d+, /);

    const images = await carousel.getByRole("group", { includeHidden: true })
      .getByRole("img", { includeHidden: true })
      .evaluateAll((nodes) => nodes.map((node) => {
        const src = new URL((node as HTMLImageElement).src);
        return src.searchParams.get("url") || src.pathname;
      }));
    const preloadLinks = await page.locator('link[rel="preload"][as="image"]')
      .evaluateAll((links) => links.map((link) =>
        link.getAttribute("imagesrcset") || link.getAttribute("href") || "",
      ));
    const preloads = decodeURIComponent([response?.headers().link, ...preloadLinks].join(" "));
    for (const image of images) {
      expect(preloads).not.toContain(image);
    }
    await expect(active.getByRole("img")).toHaveAttribute("loading", "lazy");
    const shop = carousel.getByRole("button", { name: "Shop this look", exact: true });
    const look = await shop.getAttribute("value");
    expect(look).toBeTruthy();
    await page.getByLabel("My outfit budget (USD)").fill("84.50");
    await shop.click();
    await expect(page).toHaveURL((url) => url.pathname === "/builder"
      && url.searchParams.get("look") === look && Number(url.searchParams.get("budget")) === 84.5);
  });

  test("wedding, cocktail and birthday invitations open prefilled outfit plans", async ({
    page,
  }) => {
    await page.goto("/");
    const invitations = page.getByRole("region", {
      name: "For your next invitation.",
    });
    for (const event of ["Wedding guest", "Cocktail party", "Birthday dinner"]) {
      if (!(await invitations.isVisible())) {
        await page.locator("summary").filter({ hasText: "Occasion calendar & invitation outfits" }).click();
      }
      const card = invitations.getByRole("article").filter({
        has: page.getByRole("heading", { name: event + " outfits" }),
      });
      await expect(card.getByRole("img")).toHaveAccessibleName(/\S/);
      await expect(card.locator("time")).toHaveCount(0);
      await card.getByRole("link").click();
      await expect(page).toHaveURL(/\/builder\?q=/);
      await expect(page.getByLabel("Describe the look")).toHaveValue(
        new RegExp(event, "i"),
      );
      await page.goBack();
    }
  });

  test("upcoming dates, outfit examples and linked FAQ answers are readable", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(
      "AI Fashion Photography & Campaign Builder | WearBrief",
    );
    await page.getByRole("link", { name: "Browse upcoming occasions" }).click();
    const calendar = page.getByRole("region", { name: "Upcoming occasions." });
    await expect(calendar.locator("time[datetime]")).toHaveCount(3);
    for (const card of await calendar.getByRole("article").all()) {
      await expect(card.getByRole("heading", { level: 3 })).toBeVisible();
      await expect(card.getByRole("link")).toHaveAttribute("href", /^\//);
    }
    const faq = page.getByRole("region", { name: "Outfit planning FAQs." });
    await page.getByText("Outfit planning FAQs", { exact: true }).click();
    await faq
      .getByText("How can I put together a party outfit for under $100?", {
        exact: true,
      })
      .click();
    await expect(faq.getByText(/That gives you a \$95 plan/)).toBeVisible();
    await faq.getByRole("link", { name: "Calculate my outfit budget" }).click();
    await expect(page).toHaveURL(/\/outfit-budget-calculator$/);
  });
});
