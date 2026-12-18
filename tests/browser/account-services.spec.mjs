import { expect, test } from "@playwright/test";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";
import { alice } from "../platform-fixture.mjs";

test("signup, recovery, login and billing work while retired tools cannot start a job", async ({ page }, info) => {
  test.setTimeout(120000);
  const fixture = await startMerchantFixture({ signup: true });
  const { origin, email, password, db } = fixture;
  try {
    await page.goto(origin + "/login");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    await expect(main.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
    await expect(main.locator('form[action^="/auth/google?"]')).toHaveAttribute("method", "post");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (info.project.name === "desktop") await main.locator('img').evaluate(image => image.decode());
    await page.screenshot({ path: info.outputPath("sign-in.png") });

    await main.getByRole("link", { name: "Create an account" }).click();
    await expect(main.getByRole("heading", { name: "Create your account" })).toBeVisible();
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("checkbox", { name: /18 or older/ }).check();
    await main.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(origin + "/account");
    await expect(main.getByText(email, { exact: true })).toBeVisible();
    await db.query("select brand_create_workspace($1, 'Existing business')", [alice]);

    await main.getByRole("button", { name: "Sign out" }).click();
    await expect(main.getByRole("heading", { name: /Create with WearBrief/ })).toBeVisible();
    await main.getByRole("link",{name:"Log in",exact:true}).click();
    await expect(main.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    await main.getByRole("link", { name: "Forgot password?" }).click();
    await expect(main.getByRole("heading", { name: "Reset your password" })).toBeVisible();
    await page.getByLabel("Email address").fill(email);
    await main.getByRole("button", { name: "Email reset link" }).click();
    await expect(main.getByRole("status")).toContainText("a reset link is on its way");

    await page.goto(origin + "/login?next=%2Fbrands%2Fstudio%2Fimage-ads");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await main.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(origin + "/account");
    await expect(main.getByRole("heading", { name: "Your account" })).toBeVisible();
    await expect(page.getByRole("link", { name: /campaign|try.on|closet|adradar/i })).toHaveCount(0);
    const accountNav = main.getByRole("navigation", { name: "Your account" });
    await accountNav.getByRole("link", { name: "Settings" }).click();
    await expect(page.getByLabel("Display name")).toBeVisible();
    await accountNav.getByRole("link", { name: "Billing" }).click();
    await expect(page).toHaveURL(origin + "/billing");
    await expect(main.getByRole("heading", { name: /billing/i }).first()).toBeVisible();
    await page.getByRole("navigation", { name: "Support and policies" }).getByRole("link", { name: "Pricing" }).click();
    await expect(page).toHaveURL(origin + "/pricing");
    await expect(main.getByRole("heading", { name: "Outfit planner · $0" })).toBeVisible();
    await main.getByRole("link", { name: "business billing" }).click();
    await expect(page).toHaveURL(/\/brands\/billing(?:\?|$)/);
    await expect(main.getByRole("heading", { name: /billing/i }).first()).toBeVisible();

    const campaign = await page.request.get(origin + "/brands/dashboard");
    expect(campaign.status()).toBe(200);
    const generation = await page.request.post(origin + "/api/brands/copy", { data: { action: "generate" } });
    expect(generation.status()).toBe(410);
    expect((await generation.json()).error).toContain("retired");
    const { rows } = await db.query(`select
      (select count(*)::int from brand_jobs) as jobs,
      (select count(*)::int from brand_checkout_orders) as orders,
      (select count(*)::int from payment_fulfillments) as payments`);
    expect(rows).toEqual([{ jobs: 0, orders: 0, payments: 0 }]);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});
