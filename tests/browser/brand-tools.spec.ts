import { expect, test } from "@playwright/test";

test("brand calculators and brief builder produce usable outputs locally", async ({
  page,
}) => {
  const calls: string[] = [];
  page.on("request", (r) => {
    if (/\/api\/brands|fal\.run|stripe\.com|scrapecreators\.com/.test(r.url()))
      calls.push(r.url());
  });
  await page.goto("/brands/tools/photography-cost-calculator");
  await page.getByRole("button", { name: "Calculate" }).click();
  await expect(page.locator("output")).toContainText(
    "20 approved images · $900.00 estimated total · $45.00 per approved image",
  );
  await page.goto("/brands/tools/campaign-budget-calculator");
  await page.getByRole("button", { name: "Calculate" }).click();
  await expect(page.locator("output")).toContainText(
    "$600.00 available for distribution · $200.00 per variation",
  );
  await page.getByLabel("Planned production spend").fill("1200");
  await page.getByRole("button", { name: "Calculate" }).click();
  await expect(page.locator("output")).toContainText(
    "exceed the total by $300.00",
  );
  await page.goto("/brands/tools/fashion-advertising-brief");
  await page.getByLabel("Product", { exact: true }).fill("Canvas jacket");
  await page.getByLabel("Audience", { exact: true }).fill("Commuters");
  await page.getByLabel("Verifiable product detail").fill("Two button pockets");
  await page.getByLabel("Customer action").fill("view the collection");
  await page.getByRole("button", { name: "Create brief" }).click();
  await expect(page.locator("output")).toContainText("Product — Canvas jacket");
  await expect(page.locator("output")).toContainText("Two button pockets");
  expect(calls).toEqual([]);
});
