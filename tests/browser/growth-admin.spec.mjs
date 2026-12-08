import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

test("the admin daily goal reads distinct consenting browsers from the report query", async ({ page }) => {
  test.skip((process.env.WEARIT_TEST_GROWTH_ENABLED ?? process.env.NEXT_PUBLIC_GROWTH_ANALYTICS_ENABLED) !== "true",
    "Run against a build with optional growth measurement enabled.");
  const fixture = await startMerchantFixture({ adminReporting: true });
  try {
    const visitor = randomUUID();
    await fixture.db.query("insert into growth_visitors (id,landing,cluster,channel) values ($1,'/','Home','direct')", [visitor]);
    await fixture.db.query("insert into growth_sessions (id,visitor_id,landing,cluster,channel) select gen_random_uuid(),$1,'/','Home','direct' from generate_series(1,2)", [visitor]);
    await page.request.post(fixture.origin + "/auth/login", {
      form: { email: fixture.email, password: fixture.password, next: "/admin/growth" }, maxRedirects: 0,
    });
    await page.goto(fixture.origin + "/admin/growth");
    const report = page.getByRole("region", { name: "Daily visitors" });
    await expect(report.getByText("1 of 100", { exact: true })).toBeVisible();
    await expect(report.getByRole("row")).toHaveCount(8);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});
