import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";
import { alice } from "../platform-fixture.mjs";

test("a first-time brand owner can sign in from pricing and manage billing for the right workspace", async ({
  page,
}) => {
  test.setTimeout(150000);
  const fixture = await startMerchantFixture();
  try {
    await page.goto(fixture.origin + "/brands/pricing");
    await expect(
      page.getByRole("heading", { name: "Business pricing" }),
    ).toBeVisible();
    await page.getByRole("button", { name: /Yearly/ }).click();
    const chosen = page.getByRole("link", { name: "Choose Pro" });
    await expect(chosen).toHaveAttribute(
      "href",
      "/brands/billing?plan=pro_yearly#offer-pro_yearly",
    );
    await chosen.click();
    await expect(
      page.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
    const destination = "/brands/billing?plan=pro_yearly";
    expect(new URL(page.url()).searchParams.get("next")).toBe(destination);
    await page.getByLabel("Email address").fill(fixture.email);
    await page.getByLabel("Password", { exact: true }).fill(fixture.password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Continue to billing" }),
    ).toBeVisible();
    expect(
      (await fixture.db.query("select id from brand_workspaces")).rows,
    ).toEqual([]);
    await page.getByRole("button", { name: "Continue to billing" }).click();
    await expect(page).toHaveURL(
      /\/brands\/billing\?workspace=[\da-f-]+&plan=pro_yearly#offer-pro_yearly$/i,
    );
    await expect(page.locator("#offer-pro_yearly strong")).toHaveText("$490");
    const workspace = new URL(page.url()).searchParams.get("workspace");
    const { rows } = await fixture.db.query(
      "select workspace_id, user_id, role from brand_members where workspace_id=$1",
      [workspace],
    );
    expect(rows).toEqual([
      { workspace_id: workspace, user_id: alice, role: "owner" },
    ]);
    await expect(
      page.getByRole("heading", { name: "Business billing", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("No purchases recorded.")).toBeVisible();
    // The fixture explicitly disables Stripe. Availability should reflect that configuration.
    await expect(
      page.locator('form[action="/api/brands/billing/checkout"]'),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Checkout unavailable" }).first(),
    ).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Billing portal" }),
    ).toHaveCount(0);

    const order = randomUUID();
    await fixture.db.query(
      "insert into brand_checkout_orders(id,owner_id,workspace_id,request_key,plan,price_id,list_cents,generation,research,workspace_limit) values($1,$2,$3,gen_random_uuid(),'pro','price_fixture',9900,150,100,1)",
      [order, alice, workspace],
    );
    await fixture.db.query(
      "select brand_confirm_payment($1,$2,$3,'cus_fixture',9900,$4)",
      [order, "cs_" + order, "pi_" + order, new Date().toISOString()],
    );
    await page.reload();
    const portal = page.locator('form[action="/api/brands/billing/portal"]');
    await expect(portal).toHaveAttribute("method", "post");
    await expect(portal.locator('input[name="workspaceId"]')).toHaveValue(
      workspace,
    );
    await expect(portal.locator('input[name="purchaseId"]')).toHaveValue(order);
    await expect(
      portal.getByRole("button", { name: "Billing portal" }),
    ).toBeEnabled();
    const workspaces = await fixture.db.query(
      "select id from brand_workspaces where owner_id=$1",
      [alice],
    );
    expect(workspaces.rows).toEqual([{ id: workspace }]);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});
