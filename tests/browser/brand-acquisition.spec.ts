import { test, expect } from "@playwright/test";
import { unzipSync, strFromU8 } from "fflate";
import { readFile } from "node:fs/promises";

test("business pricing counts down beside each price and switches offers at the deadline", async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 740 });
  await page.clock.install({ time: new Date("2026-12-08T15:55:00Z") });
  await page.goto("/brands/pricing");
  const plans = page.getByRole("region", { name: "Business plans" });
  const lifetime = plans.getByRole("article", { name: "Lifetime access" });
  const subscription = plans.getByRole("article", { name: "Business subscription" });
  await expect(plans.getByRole("article")).toHaveCount(2);
  await expect(plans).not.toContainText(/credits?/i);
  await expect(plans).not.toContainText(/Pakistan time/i);
  await expect(lifetime).toContainText("$99 one time");
  const referencePrice = lifetime.locator("s");
  await expect(referencePrice).toContainText("$199");
  await expect(referencePrice).toHaveCSS("text-decoration-line", "line-through");
  const [former, current] = await lifetime.locator(".brand-lifetime-amounts > *").evaluateAll(
    elements => elements.map(element => element.getBoundingClientRect().toJSON()),
  );
  expect(former.right).toBeLessThanOrEqual(current.left);
  expect(former.bottom).toBeGreaterThan(current.top);
  await expect(subscription.locator("s")).toHaveCount(0);
  await expect(subscription).toContainText("$99 / month");
  await expect(subscription).toContainText("$990 / year");
  await expect(lifetime.getByRole("link", { name: "Choose lifetime access" })).toHaveAttribute("href", /plan=lifetime/);
  await expect(subscription.getByRole("button", { name: "Choose monthly" })).toBeDisabled();
  await expect(subscription.getByRole("button", { name: "Choose yearly" })).toBeDisabled();
  await expect(lifetime.getByText("Offer ends in", { exact: true })).toBeVisible();
  await expect(subscription.getByText("Starts in", { exact: true })).toBeVisible();
  const initialTick = new Date("2026-12-08T15:57:59Z");
  await page.clock.pauseAt(initialTick);
  for (const card of [lifetime, subscription]) {
    const timer = card.getByRole("timer");
    await expect(timer).toContainText(/08d\s*03h\s*02m\s*01s/i);
    const clock = await timer.boundingBox();
    const priceParts = await card.locator(".brand-price").first().evaluate((element) => {
      return Array.from(element.childNodes).filter(node => node.textContent?.trim()).map(node => {
        if (node instanceof Element) return node.getBoundingClientRect().toJSON();
        const text = document.createRange();
        text.selectNodeContents(node);
        return text.getBoundingClientRect().toJSON();
      });
    });
    expect(clock).not.toBeNull();
    expect(clock!.x).toBeGreaterThanOrEqual(Math.max(...priceParts.map(part => part.right)));
    expect(clock!.y + clock!.height).toBeGreaterThan(priceParts[0].top);
    expect(clock!.y).toBeLessThan(priceParts[0].bottom);
  }
  await page.clock.runFor(1000);
  await expect(lifetime.getByRole("timer")).toContainText(/08d\s*03h\s*02m\s*00s/i);
  await expect(subscription.getByRole("timer")).toContainText(/08d\s*03h\s*02m\s*00s/i);
  const cutoff = Date.parse("2026-12-16T19:00:00Z");
  await page.clock.fastForward(cutoff - initialTick.getTime() - 2000);
  await expect(lifetime.getByRole("timer")).toContainText(/00d\s*00h\s*00m\s*01s/i);
  await page.clock.runFor(1000);
  await expect(plans.getByRole("timer")).toHaveCount(0);
  await expect(referencePrice).toHaveCount(0);
  await expect(plans).not.toContainText(/Pakistan time/i);
  await expect(lifetime.getByRole("button", { name: "Choose lifetime access" })).toBeDisabled();
  await expect(subscription.getByRole("link", { name: "Choose monthly" })).toHaveAttribute("href", /plan=monthly/);
  await expect(subscription.getByRole("link", { name: "Choose yearly" })).toHaveAttribute("href", /plan=yearly/);
});

test("merchant can explore the sample from home, compare pricing, register and retain campaign intent", async ({
  page,
}, info) => {
  await page.goto("/");
  if (info.project.name === "mobile")
    await page.getByRole("banner").getByLabel("Open menu", { exact: true }).click();
  const nav = page.getByRole("banner").getByRole("navigation", {
    name: info.project.name === "mobile" ? "More navigation" : "Main navigation",
  });
  await nav.locator("summary").filter({ hasText: "Solutions" }).click();
  await nav.getByRole("link", { name: "Sample campaign", exact: true }).click();
  await expect(page.getByRole("heading", { name: "The sample campaign studio." })).toBeVisible();
  if (info.project.name === "mobile")
    await page.getByRole("banner").getByLabel("Open menu", { exact: true }).click();
  await nav.getByRole("link", { name: "Pricing", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Lifetime access", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Create a free brand workspace" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Create your brand account" }),
  ).toBeVisible();
  await expect(page.locator('input[name="next"]')).toHaveValue(
    "/brands/campaigns",
  );
  await page.getByRole("link", { name: "Already registered? Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: "Sign in to your brand workspace" }),
  ).toBeVisible();
});
test("a shared sample opens its own preset and exports the photograph and separate captions", async ({
  page,
}) => {
  await page.goto("/brands/demo?example=winter");
  await expect(page.getByLabel("Headline", { exact: true })).toHaveValue(
    "The winter edition",
  );
  await page.getByText("Typography, crop and layers", { exact: true }).click();
  await page.getByLabel("Headline width", { exact: true }).press("Home");
  await page
    .getByLabel("Headline horizontal position", { exact: true })
    .press("ArrowRight");
  await page.getByRole("button", { name: "Approve design" }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download campaign ZIP" }).click();
  const file = await pending;
  const path = await file.path();
  expect(path).toBeTruthy();
  const files = unzipSync(await readFile(path!));
  expect(files["photographs/demo-winter.webp"].byteLength).toBeGreaterThan(
    1000,
  );
  expect(strFromU8(files["captions.txt"])).toContain("The winter edition");
});
