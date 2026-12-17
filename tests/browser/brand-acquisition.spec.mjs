import { expect, test } from "@playwright/test";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

test("business pricing changes the available billing options at the offer deadline", async ({ page }) => {
  const fixture = await startMerchantFixture();
  try {
    const beforeCutoff = new Date("2026-12-16T18:59:55Z");
    await page.clock.install({ time: beforeCutoff });
    await page.clock.pauseAt(new Date(beforeCutoff.getTime() + 1000));
    await page.goto(fixture.origin + "/brands/pricing");
    await expect(page).toHaveURL(/\/brands\/pricing$/);
    const plans = page.getByRole("region", { name: "Business plans" });
    const lifetime = plans.getByRole("article", { name: "Lifetime access" });
    const subscription = plans.getByRole("article", { name: "Business subscription" });
    await expect(lifetime).toContainText("$99");
    await expect(subscription).toContainText("$990 per year");
    await expect(lifetime.getByRole("link", { name: "Choose lifetime access" })).toHaveAttribute("href", /plan=lifetime/);
    await expect(subscription.getByRole("button", { name: "Choose monthly" })).toBeDisabled();
    await page.clock.fastForward(5000);
    await expect(lifetime.getByRole("button", { name: "Choose lifetime access" })).toBeDisabled();
    await expect(subscription.getByRole("link", { name: "Choose monthly" })).toHaveAttribute("href", /plan=monthly/);
    await expect(subscription.getByRole("link", { name: "Choose yearly" })).toHaveAttribute("href", /plan=yearly/);
  } finally {
    await fixture.close();
  }
});
