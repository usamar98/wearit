import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";
import { require as loadTypeScript } from "tsx/cjs/api";
const {defaultBrief, defaultKit, firstDesign} = loadTypeScript("../../src/lib/brands/content.ts",import.meta.url);

test("merchant signs in, uploads a garment, imports products and exports a campaign from saved research", async ({
  page,
}) => {
  test.setTimeout(120000);
  page.setDefaultTimeout(20000);
  const fixture = await startMerchantFixture();
  try {
    const login = await page.request.post(fixture.origin + "/auth/login", {
      form: {
        email: fixture.email,
        password: fixture.password,
        next: "/brands/dashboard",
      },
      maxRedirects: 0,
    });
    expect(login.status()).toBe(303);
    await page.goto(fixture.origin + "/brands/dashboard");
    await page.getByLabel("Brand or studio name").fill("Test atelier");
    await page.getByRole("button", { name: "Create workspace" }).click();
    await expect(
      page.getByRole("heading", { name: "My campaigns", exact: true, level: 1 }),
    ).toBeVisible();
    await expect(page).toHaveURL(url => url.pathname === "/brands/dashboard" && Boolean(url.searchParams.get("workspace")));
    const workspace = new URL(page.url()).searchParams.get("workspace");
    expect(workspace).toBeTruthy();
    const go = async (path) =>
      page.goto(fixture.origin + "/brands/" + path + "?workspace=" + workspace);
    await page.keyboard.press("Control+k");
    const toolFinder = page.getByRole("searchbox", { name: "Find a workspace tool" });
    await expect(toolFinder).toBeFocused();
    await toolFinder.fill("asset");
    await toolFinder.press("Enter");
    await expect(page.getByRole("heading", { name: "Asset library", exact: true })).toBeVisible();
    expect(new URL(page.url()).searchParams.get("workspace")).toBe(workspace);
    await page.getByLabel("Asset name").fill("Cotton reference");
    await page
      .getByLabel("Image under 3 MB")
      .setInputFiles("public/editorial/off-duty.webp");
    await page
      .getByRole("checkbox", { name: /I have commercial rights/ })
      .check();
    await page.getByRole("button", { name: "Upload asset" }).click();
    await expect(
      page.getByRole("heading", { name: "Cotton reference" }),
    ).toBeVisible();
    const filters = page.getByRole("search", { name: "Asset filters" });
    await filters.getByLabel("Find an asset").fill("missing");
    await filters.getByRole("button", { name: "Apply filters" }).click();
    await expect(page.getByText("0 matching assets", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Cotton reference" })).toHaveCount(0);
    await page.getByRole("link", { name: "Clear filters" }).click();
    await expect(filters.getByLabel("Find an asset")).toHaveValue("");
    await filters.getByLabel("Media type").selectOption("product");
    await filters.getByRole("button", { name: "Apply filters" }).click();
    await expect(page.getByText("1 matching asset", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Cotton reference" })).toBeVisible();
    await go("brand-kit");
    await page.getByLabel("Product positioning").fill("Shirts for the city");
    await expect(page.getByRole("complementary", { name: "Brand identity preview" }).getByText("Shirts for the city")).toBeVisible();
    await page.getByLabel("Brand voice").fill("Warm and straightforward");
    await page.getByRole("button", { name: "Save brand kit" }).click();
    await expect(page.getByText("Brand kit saved.")).toBeVisible();
    await go("products");
    await page.getByLabel("Product name").fill("Cotton shirt");
    await page.getByLabel("Verified price").fill("69.00");
    await page
      .getByLabel("Original photograph")
      .selectOption({ label: "Cotton reference" });
    await page
      .getByRole("button", { name: "Save product", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Cotton shirt" }),
    ).toBeVisible();
    await page.getByText("Import a product CSV", { exact: true }).click();
    await page.getByLabel("Product CSV", { exact: true }).setInputFiles({
      name: "fixture.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        'name,price,currency,sku\n"Linen skirt, teal",72.12,USD,SK-1\n',
      ),
    });
    await page.getByRole("button", { name: "Import CSV", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Linen skirt, teal" }),
    ).toBeVisible();
    const imported = await fixture.db.query(
      "select price_cents from brand_products where sku='SK-1'",
    );
    expect(imported.rows[0].price_cents).toBe(7212);
    const product = (
      await fixture.db.query(
        "select * from brand_products where name='Cotton shirt'",
      )
    ).rows[0];
    const freeDraftId = randomUUID(),
      api = fixture.origin + "/api/brands/workspace";
    const freeDraft = await page.request.post(api, {
      data: {
        action: "campaign",
        workspace,
        id: freeDraftId,
        product: product.id,
        name: "Free draft",
        brief: defaultBrief,
      },
    });
    expect(freeDraft.status()).toBe(200);
    const attempted = await page.request.post(api, {
      data: {
        action: "design",
        workspace,
        id: freeDraftId,
        design: firstDesign(defaultKit, product, defaultBrief),
        approved: true,
        revision: 0,
      },
    });
    expect([402, 403]).toContain(attempted.status());
    const order = randomUUID();
    await fixture.db.query(
      "insert into brand_checkout_orders(id,owner_id,workspace_id,request_key,plan,price_id,list_cents,generation,research,workspace_limit) select $1,owner_id,id,gen_random_uuid(),'pro','price_fixture',29900,350,500,3 from brand_workspaces where id=$2",
      [order, workspace],
    );
    await fixture.db.query(
      "select brand_confirm_payment($1,$2,$3,'cus_fixture',29900,$4)",
      [order, "cs_" + order, "pi_" + order, new Date().toISOString()],
    );
    const adId = "1234",
      stamp = new Date().toISOString();
    const ad = {
      id: adId,
      platform: "meta",
      advertiser: "Fixture label",
      advertiserId: "123",
      copy: "Untrusted source excerpt",
      format: "IMAGE",
      cta: null,
      start: null,
      end: null,
      active: true,
      source: "https://www.facebook.com/ads/library/?id=" + adId,
      landing: null,
      placements: [],
      retrieved: stamp,
      offer: null,
    };
    await fixture.db.query(
      "select brand_record_radar_page($1,$2,'filters','request',$3,null)",
      [
        workspace,
        randomUUID(),
        JSON.stringify({
          ads: [ad],
          companies: [],
          cursor: null,
          retrieved: stamp,
        }),
      ],
    );
    await page.goto(
      fixture.origin +
        "/brands/intelligence/ads?" +
        new URLSearchParams({ workspace, ad: adId, platform: "meta" }),
    );
    await expect(
      page.getByRole("heading", { name: "Fixture label" }),
    ).toBeVisible();
    await page.getByText("Collection and notes", { exact: true }).click();
    await page.getByLabel("Collection", { exact: true }).fill("Spring edit");
    await page
      .getByLabel("Research notes")
      .fill("Show our garment in natural light.");
    await page.getByRole("button", { name: "Save to board" }).click();
    await expect(page.getByText("Reference saved.")).toBeVisible();
    await go("intelligence/saved");
    await page.getByRole("button", { name: "Create My Campaign" }).click();
    await page.getByLabel("Campaign name").fill("Cotton collection");
    await page
      .getByLabel("Merchant product")
      .selectOption({ label: "Cotton shirt · 69.00 USD" });
    await page.getByRole("button", { name: "Continue" }).click();
    const direction = await page
      .getByLabel("Original creative direction")
      .inputValue();
    expect(direction).toContain("your own garment");
    expect(direction).not.toContain(ad.copy);
    await page.getByRole("button", { name: "Continue" }).click();
    await page
      .getByRole("checkbox", { name: /I verified the product/ })
      .check();
    await page
      .getByRole("button", { name: "Create editable campaign" })
      .click();
    await expect(page.getByLabel("Headline", { exact: true })).toHaveValue(
      "Cotton shirt",
    );
    await page.getByRole("combobox", { name: /^Template\b/ }).selectOption("2");
    await page.getByText("Typography, crop and layers", { exact: true }).click();
    await page.getByLabel("Brand name", { exact: true }).fill("Juniper Atelier");
    await page.getByLabel("Headline", { exact: true }).fill("The cotton edit");
    await page.getByLabel("Caption", { exact: true }).fill("A closer look at our cotton shirt.");
    await page.getByRole("button", { name: "Approve design" }).click();
    await expect(
      page.getByRole("button", { name: "Approved", exact: true }),
    ).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download PNG" }).click();
    const file = await download;
    expect(await file.failure()).toBeNull();
    const meta = await sharp(await readFile(await file.path())).metadata();
    expect([meta.width, meta.height]).toEqual([1080, 1350]);
    expect(
      (
        await fixture.db.query(
          "select approved,design->>'brand' as brand,design->>'template' as template,design->'cards'->0->>'title' as headline from brand_campaigns where name='Cotton collection'",
        )
      ).rows,
    ).toEqual([{ approved: true, brand: "Juniper Atelier", template: "2", headline: "The cotton edit" }]);
    expect(
      (await fixture.db.query("select count(*)::int as count from brand_jobs"))
        .rows[0].count,
    ).toBe(0);
    expect(fixture.errors).toEqual([]);
  } finally {
    if (fixture.errors.length) console.error(fixture.errors);
    await fixture.close();
  }
});
