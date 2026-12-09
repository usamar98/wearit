import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

test("a writer imports a storefront product once and reuses its private workspace photo", async ({ page }) => {
  test.setTimeout(120000);
  const fixture = await startMerchantFixture({ mockMerchantPage: true });
  try {
    const url = "https://store.fixture.com/products/ivory-blazer";
    const endpoint = workspace => fixture.origin + "/api/brands/products/import?workspace=" + workspace;
    const submit = (workspace, permission = true) => page.request.post(endpoint(workspace), { data: { url, permission } });
    expect((await submit(randomUUID())).status()).toBe(401);
    const login = await page.request.post(fixture.origin + "/auth/login", {
      form: { email: fixture.email, password: fixture.password, next: "/brands/dashboard" }, maxRedirects: 0,
    });
    expect(login.status()).toBe(303);
    const created = await page.request.post(fixture.origin + "/api/brands/workspace", { data: { action: "create", name: "Linen Studio" } });
    const { id: workspace } = await created.json();
    expect((await submit(randomUUID())).status()).toBe(403);
    expect((await submit(workspace, false)).status()).toBe(400);
    await page.goto(fixture.origin + "/brands/dashboard?workspace=" + workspace + "&new=1&entry=url");
    const form = page.getByRole("form", { name: "Import a merchant product" });
    await expect(form).toBeVisible();
    await form.getByLabel("Product URL").fill(url);
    const button = form.getByRole("button", { name: "Import product" });
    await expect(button).toBeDisabled();
    await form.getByRole("checkbox").check();
    const response = page.waitForResponse(value => value.url() === endpoint(workspace) && value.request().method() === "POST");
    await button.click();
    const imported = await response;
    expect(imported.status(), await imported.text()).toBe(201);
    const { productId, asset } = await imported.json();
    await expect(page.getByRole("dialog")).not.toBeVisible();
    await expect(page.getByRole("button", { name: /Choose a product, Ivory blazer/ })).toBeVisible();
    const confirmed = await submit(workspace);
    expect(confirmed.status()).toBe(200);
    expect((await confirmed.json()).asset.id).toBe(asset.id);
    const { rows } = await fixture.db.query(
      "select p.id,p.product_url,p.asset_id,a.mime,a.approved,a.storage_path from brand_products p join brand_assets a on a.id=p.asset_id and a.workspace_id=p.workspace_id where p.workspace_id=$1", [workspace],
    );
    expect(rows).toEqual([{ id: productId, product_url: url, asset_id: asset.id, mime: "image/webp", approved: true,
      storage_path: workspace + "/originals/" + asset.id + ".webp" }]);
    await fixture.db.query("update brand_members set role='viewer' where workspace_id=$1", [workspace]);
    expect((await submit(workspace)).status()).toBe(403);
  } finally { await fixture.close(); }
});
