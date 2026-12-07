import { test, expect } from "@playwright/test";
import { unzipSync, strFromU8 } from "fflate";
import { readFile } from "node:fs/promises";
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
    page.getByRole("heading", { name: "Brand Starter", exact: true }),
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
