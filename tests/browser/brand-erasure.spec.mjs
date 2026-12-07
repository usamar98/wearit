import { expect, test } from "@playwright/test";
import { alice } from "../platform-fixture.mjs";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

test("a verified merchant can request erasure and see its reference without starting personal cleanup", async ({
  page,
}) => {
  test.setTimeout(120000);
  const fixture = await startMerchantFixture();
  try {
    await fixture.db.query(
      "select brand_create_workspace($1,'Local atelier')",
      [alice],
    );
    const post = (path, form) =>
      page.request.post(fixture.origin + path, {
        form,
        headers: { accept: "application/json" },
        maxRedirects: 0,
      });
    const deletion = (password) =>
      post("/api/account/delete", { confirm: "DELETE", password });
    expect((await deletion(fixture.password)).status()).toBe(401);
    expect(
      (
        await post("/auth/login", {
          email: fixture.email,
          password: fixture.password,
          next: "/account/settings",
        })
      ).status(),
    ).toBe(303);
    expect((await deletion("incorrect-password")).status()).toBe(403);
    fixture.accountExit.failPreflight = true;
    expect((await deletion(fixture.password)).status()).toBe(503);
    expect(fixture.accountExit.effects).toEqual([]);
    expect(
      (
        await fixture.db.query(
          "select count(*)::int as n from brand_account_closures",
        )
      ).rows[0].n,
    ).toBe(0);
    fixture.accountExit.failPreflight = false;
    expect((await deletion(fixture.password)).status()).toBe(303);
    expect((await deletion(fixture.password)).status()).toBe(303);
    const { rows } = await fixture.db.query(
      "select id,status from brand_account_closures",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("review_requested");
    await page.goto(fixture.origin + "/account/settings");
    await expect(page.getByText(new RegExp(rows[0].id))).toBeVisible();
    expect(fixture.accountExit.effects).toEqual([]);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});
