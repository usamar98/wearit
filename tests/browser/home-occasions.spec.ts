import { expect, test } from "@playwright/test";

const eventLooks = /Garden wedding|Cocktail party|Birthday dinner/i;

test("event looks rotate automatically and the shopper can pause and resume", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/");
  const carousel = page.getByRole("region", { name: "Event outfit inspiration" });
  const slide = carousel.getByRole("group", { name: eventLooks });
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

test("reduced motion keeps event looks still and allows browsing all three photos", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.goto("/");
  const carousel = page.getByRole("region", { name: "Event outfit inspiration" });
  const slide = carousel.getByRole("group", { name: eventLooks });
  await expect(
    carousel.getByRole("button", { name: "Play slideshow" }),
  ).toBeVisible();
  const original = await slide.getAttribute("aria-label");
  await page.clock.fastForward(15_000);
  await expect(slide).toHaveAttribute("aria-label", original!);

  const visited: string[] = [];
  for (let index = 0; index < 3; index++) {
    const image = slide.getByRole("img");
    await expect(image).toHaveAccessibleName(/\bwoman\b/i);
    await expect(image).toHaveAccessibleName(/\bman\b/i);
    await expect
      .poll(() =>
        image.evaluate((node) => (node as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
    visited.push((await slide.getAttribute("aria-label"))!);
    await carousel.getByRole("button", { name: "Next editorial look" }).click();
  }
  await expect(slide).toHaveAttribute("aria-label", original!);
  for (const name of ["Garden wedding", "Cocktail party", "Birthday dinner"]) {
    expect(visited.join("\n")).toMatch(new RegExp(name, "i"));
  }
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

  test("wedding, cocktail and birthday invitations open prefilled outfit plans", async ({
    page,
  }) => {
    await page.goto("/");
    const invitations = page.getByRole("region", {
      name: "For your next invitation.",
    });
    for (const event of ["Wedding guest", "Cocktail party", "Birthday dinner"]) {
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
      "Occasion Outfit Ideas & Free Outfit Planner | WearIt",
    );
    await page.getByRole("link", { name: "Browse upcoming occasions" }).click();
    const calendar = page.getByRole("region", { name: "Upcoming occasions." });
    await expect(calendar.locator("time[datetime]")).toHaveCount(3);
    for (const card of await calendar.getByRole("article").all()) {
      await expect(card.getByRole("heading", { level: 3 })).toBeVisible();
      await expect(card.getByRole("link")).toHaveAttribute("href", /^\//);
    }
    const faq = page.getByRole("region", { name: "Outfit planning FAQs." });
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
