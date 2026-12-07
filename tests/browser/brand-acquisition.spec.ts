import { test, expect } from "@playwright/test";
import { unzipSync, strFromU8 } from "fflate";
import { readFile } from "node:fs/promises";

test("business pricing switches the same two cards at midnight Pakistan time", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-16T18:59:00Z") });
  await page.goto("/brands/pricing");
  const plans = page.getByRole("region", { name: "Business plans" });
  const lifetime = plans.getByRole("article", { name: "Lifetime access" });
  const subscription = plans.getByRole("article", { name: "Business subscription" });
  await expect(plans.getByRole("article")).toHaveCount(2);
  await expect(plans).not.toContainText(/credits?/i);
  await expect(lifetime).toContainText("$99 one time");
  await expect(subscription).toContainText("$99 / month");
  await expect(subscription).toContainText("$990 / year");
  await expect(lifetime.getByRole("link", { name: "Choose lifetime access" })).toHaveAttribute("href", /plan=lifetime/);
  await expect(subscription.getByRole("button", { name: "Choose monthly" })).toBeDisabled();
  await expect(subscription.getByRole("button", { name: "Choose yearly" })).toBeDisabled();
  await page.clock.fastForward(60_000);
  await expect(lifetime.getByRole("button", { name: "Choose lifetime access" })).toBeDisabled();
  await expect(subscription.getByRole("link", { name: "Choose monthly" })).toHaveAttribute("href", /plan=monthly/);
  await expect(subscription.getByRole("link", { name: "Choose yearly" })).toHaveAttribute("href", /plan=yearly/);
});

test("merchant can discover Brands from home, compare pricing, register and retain campaign intent", async ({
  page,
}, info) => {
  await page.goto("/");
  if (info.project.name === "mobile")
    await page.getByRole("banner").getByLabel("Open menu", { exact: true }).click();
  await page
    .getByRole("banner")
    .getByRole("link", { name: "For Brands", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Your product. Your brand. An entire campaign.",
    }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Pricing details", exact: true })
    .click();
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
