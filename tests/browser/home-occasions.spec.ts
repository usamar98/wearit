import { expect, test } from "@playwright/test";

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
