import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

test("merchant opens a dated market calendar occasion directly in Campaign Planner", async ({ page }) => {
  const fixture = await startMerchantFixture();
  try {
    await page.request.post(fixture.origin + "/auth/login", {
      form: { email: fixture.email, password: fixture.password, next: "/brands/dashboard" },
      maxRedirects: 0,
    });
    const created = await page.request.post(fixture.origin + "/api/brands/workspace", {
      data: { action:"create", name:"Southern Collection" },
    });
    expect(created.ok()).toBeTruthy();
    const { id: workspace } = await created.json();
    const product = randomUUID();
    await fixture.db.query(
      "insert into brand_products(id,workspace_id,name,category) values($1,$2,'Linen shirt','Shirts')",
      [product, workspace],
    );
    await page.goto(fixture.origin + "/brands/intelligence/demand?workspace=" + workspace);
    await page.getByLabel("Target country").selectOption("AU");
    await page.getByRole("combobox").filter({has:page.locator('option[value="' + product + '"]')}).selectOption(product);
    const section = page.getByRole("region", { name:"Seasonal opportunity calendar" });
    const plan = section.getByRole("link", { name:"Plan for Australia Day", includeHidden:true });
    if (!(await plan.isVisible())) await section.locator("summary").click();
    const handoff = new URL(await plan.getAttribute("href"), fixture.origin);
    expect(handoff.searchParams.get("occasion")).toMatch(/^Australia Day · \d{4}-01-26$/);
    expect(handoff.searchParams.has("research")).toBeFalsy();
    await plan.click();
    await expect(page.getByLabel("Target market")).toHaveValue("Australia");
    await expect(page.getByLabel("Campaign season")).toHaveValue("summer");
    await expect(page.getByLabel("Campaign occasion")).toHaveValue(handoff.searchParams.get("occasion"));
    await expect(page.getByRole("combobox",{name:"Product",exact:true})).toHaveValue(product);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});
