import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

test("a new merchant registers and opens an editable campaign from one garment photograph", async ({
  page,
}) => {
  test.setTimeout(120000);
  const fixture = await startMerchantFixture({ signup: true });
  try {
    await page.route(url => url.origin !== fixture.origin, route =>
      route.request().isNavigationRequest() ? route.abort() : route.continue());
    const signupPage = await page.goto(fixture.origin + "/signup?next=%2Fbrands%2Fcampaigns");
    expect(signupPage.headers()["referrer-policy"]).toBe("same-origin");
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
    await page.getByLabel("Email address").fill(fixture.email);
    await page.getByLabel("Password", { exact: true }).fill(fixture.password);
    await page.getByLabel(/I confirm I am 18/).check();
    const [signupResponse] = await Promise.all([
      page.waitForResponse(response =>
        response.url() === fixture.origin + "/auth/signup" && response.request().method() === "POST"),
      page.getByRole("button", {
        name: /create (an? |your )?account|create .*workspace/i,
      }).click(),
    ]);
    expect(await signupResponse.request().headerValue("origin")).toBe(fixture.origin);
    expect(signupResponse.status()).toBe(303);
    expect(await signupResponse.headerValue("location")).toBe(fixture.origin + "/brands/campaigns");
    await page.getByLabel("Brand or studio name").fill("Juniper Studio");
    await page.getByLabel("Business type (optional)").selectOption("Boutique");
    await page
      .getByRole("button", { name: "Create workspace", exact: true })
      .click();
    await expect(page).toHaveURL(/\/brands\/campaigns\?workspace=/);
    for (const entry of ["/login", "/signup"]) {
      const intended = new URL(page.url());
      await page.goto(fixture.origin + entry + "?next=" + encodeURIComponent(intended.pathname + intended.search));
      await expect(page).toHaveURL(intended.href);
    }
    await page
      .getByLabel("Product name", { exact: true })
      .fill("Moss cardigan");
    const bytes = await sharp("public/editorial/off-duty.webp")
      .resize(460, 620, { fit: "inside" })
      .webp()
      .toBuffer();
    await page
      .getByLabel(/^Product photograph/)
      .setInputFiles({
        name: "fixture-garment.webp",
        mimeType: "image/webp",
        buffer: bytes,
      });
    await expect(page.getByText(/short edge is under 800 px/)).toBeVisible();
    await page
      .getByRole("checkbox", { name: /I verified the product name/ })
      .check();
    await page.getByRole("button", { name: "Create campaign draft" }).click();
    await expect(page.getByLabel("Headline", { exact: true })).toHaveValue(
      "Moss cardigan",
    );
    const editorUrl = new URL(page.url());
    const workspace = editorUrl.searchParams.get("workspace");
    const campaign = editorUrl.searchParams.get("campaign");
    await page.goto(
      fixture.origin + "/brands/dashboard?workspace=" + workspace,
    );
    await expect(
      page.getByRole("heading", { name: "Brand profile" }),
    ).toBeVisible();
    await expect(
      page.getByText("2 of 7 details saved · Boutique."),
    ).toBeVisible();
    await page.getByRole("link", { name: "Moss cardigan campaign" }).click();
    await expect(page).toHaveURL(fixture.origin + "/brands/dashboard?workspace=" + workspace + "&campaign=" + campaign);
    await page.getByRole("region", { name: "Campaign workflow" })
      .getByRole("link", { name: "Open campaign" }).click();
    await expect(page).toHaveURL(fixture.origin + "/brands/campaigns?workspace=" + workspace + "&campaign=" + campaign);
    const overview = page.getByRole("region", { name: "Campaign Builder" });
    await expect(overview.getByRole("heading", { name: "Moss cardigan campaign" })).toBeVisible();
    expect(
      (
        await fixture.db.query(
          "select count(*)::int as n from brand_products where name='Moss cardigan' and asset_id is not null",
        )
      ).rows[0].n,
    ).toBe(1);
    expect(
      (await fixture.db.query("select count(*)::int as n from brand_jobs"))
        .rows[0].n,
    ).toBe(0);
    expect(
      (await fixture.db.query("select raw_user_meta_data from auth.users"))
        .rows[0].raw_user_meta_data.adult_acknowledged,
    ).toBe(true);
    expect(fixture.errors).toEqual([]);
  } finally {
    if (fixture.errors.length) console.error(fixture.errors);
    await fixture.close();
  }
});
