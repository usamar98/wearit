import { expect, test } from "@playwright/test";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

test("business pricing shows three tiers and six matching checkout destinations", async ({
  page,
}) => {
  const fixture = await startMerchantFixture();
  try {
    await page.goto(fixture.origin + "/brands/pricing");
    const plans = page.getByRole("region", { name: "Business plans" });
    for (const annual of [false, true]) {
      if (annual) await plans.getByRole("button", { name: /Yearly/ }).click();
      await expect(plans.getByRole("article")).toHaveCount(3);
      for (const [name, cost] of [
        ["Starter", 19],
        ["Pro", 49],
        ["Max", 99],
      ]) {
        const tier = plans.getByRole("article", { name, exact: true });
        await expect(tier.locator("strong")).toHaveText(
          "$" + cost * (annual ? 10 : 1),
        );
        const id = name.toLowerCase() + "_" + (annual ? "yearly" : "monthly");
        await expect(
          tier.getByRole("link", { name: "Choose " + name }),
        ).toHaveAttribute(
          "href",
          "/brands/billing?plan=" + id + "#offer-" + id,
        );
      }
    }
  } finally {
    await fixture.close();
  }
});
