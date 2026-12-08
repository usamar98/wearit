import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { strFromU8, unzipSync } from "fflate";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";
import { alice, bob } from "../platform-fixture.mjs";

test("merchant can use measured demand and a saved ad to approve, reopen and download one campaign without a provider call", async ({
  page,
}) => {
  test.setTimeout(100000);
  const fixture = await startMerchantFixture();
  try {
    await page.request.post(fixture.origin + "/auth/login", {
      form: {
        email: fixture.email,
        password: fixture.password,
        next: "/brands/dashboard",
      },
      maxRedirects: 0,
    });
    const workspace = (
      await (
        await page.request.post(fixture.origin + "/api/brands/workspace", {
          data: { action: "create", name: "Coast Studio" },
        })
      ).json()
    ).id;
    const db = fixture.db,
      product = randomUUID(),
      order = randomUUID(),
      ad = randomUUID();
    await db.query(
      "insert into brand_products(id,workspace_id,name,category,materials) values($1,$2,'Coast linen jacket','Outerwear','Linen')",
      [product, workspace],
    );
    await db.query(
      "insert into brand_checkout_orders(id,owner_id,workspace_id,request_key,plan,price_id,list_cents,generation,research,workspace_limit) values($1,$2,$3,gen_random_uuid(),'pro','price_fixture',29900,350,500,3)",
      [order, alice, workspace],
    );
    await db.query(
      "select brand_confirm_payment($1,$2,$3,'cus_fixture',29900,$4)",
      [order, "cs_" + order, "pi_" + order, new Date().toISOString()],
    );
    const seenAt = new Date().toISOString();
    const radarAd = {
      id: "34123",
      platform: "meta",
      advertiser: "Example reference",
      format: "IMAGE",
      retrieved: seenAt,
      source: "https://www.facebook.com/ads/library/?id=34123",
      offer: null,
      copy: null,
      placements: [],
    };
    await db.query(
      "insert into brand_ad_references(id,workspace_id,external_id,platform,ad,saved,retrieved_at) values($1,$2,'34123','meta',$3,true,now())",
      [ad, workspace, JSON.stringify(radarAd)],
    );
    const other = (
      await db.query("select brand_create_workspace($1,'Other studio') as id", [
        bob,
      ])
    ).rows[0].id;
    async function report(country, workspaceId, owner, n) {
      const id = randomUUID(),
        keyword = "linen jacket";
      const r = {
        id,
        keyword,
        country,
        language: "en",
        source: "DataForSEO Labs",
        observedAt: seenAt,
        seed: {
          keyword,
          volume: n,
          intent: "commercial",
          difficulty: 20,
          updatedAt: seenAt,
          months: [{ month: "2024-04", volume: n }],
        },
        related: [],
      };
      await db.query(
        "insert into brand_jobs(id,workspace_id,user_id,request_key,operation,provider,kind,credits,estimate_micros,state,payload,result) values($1,$2,$3,$4,'fashion_demand_v1','dataforseo','research',1,100,'completed',$5,$6)",
        [
          id,
          workspaceId,
          owner,
          id,
          JSON.stringify({ keyword, country, language: "en" }),
          JSON.stringify({ report: r }),
        ],
      );
      return r;
    }
    const uk = await report("GB", workspace, alice, 700),
      us = await report("US", workspace, alice, 800),
      foreign = await report("US", other, bob, 999);
    await page.goto(
      fixture.origin + "/brands/intelligence/demand?workspace=" + workspace,
    );
    await page.getByLabel("Open a report").selectOption(us.id);
    await page.getByLabel("Comparison market").selectOption(uk.id);
    await expect(
      page.getByText(
        "2024-04 · United States 800 · United Kingdom 700 estimated searches.",
      ),
    ).toBeVisible();
    await page
      .getByRole("link", { name: "Plan a campaign for linen jacket" })
      .click();
    await page.getByLabel("Saved AdRadar reference").selectOption(ad);
    await page.getByLabel("Campaign name").fill("Coast launch");
    await page.getByRole("button", { name: "Draft campaign plan" }).click();
    await expect(page.getByText("Measured search demand")).toBeVisible();
    await expect(page.getByText("Observed advertisement")).toBeVisible();
    await page
      .getByLabel("Campaign concept")
      .fill("A three-shot linen jacket study.");
    await page.getByLabel("I approve this brief").check();
    await page
      .getByRole("button", { name: "Save approved campaign plan" })
      .click();
    await page
      .getByRole("link", { name: "Campaign overview and downloads" })
      .click();
    await expect(page).toHaveURL(/\/brands\/campaigns\?.*campaign=/);
    const campaign = new URL(page.url()).searchParams.get("campaign");
    const record = (
      await db.query(
        "select planner,planner_revision from brand_campaigns where id=$1 and workspace_id=$2",
        [campaign, workspace],
      )
    ).rows[0];
    expect(record.planner.evidence.demand.volume).toBe(800);
    expect(record.planner.evidence.ad.id).toBe(ad);
    expect(record.planner.quantities).toEqual({
      photos: 4,
      ads: 3,
      carousels: 1,
      videos: 1,
      headlines: 3,
      captions: 3,
    });
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download campaign ZIP" }).click();
    const zip = unzipSync(await readFile(await (await downloading).path()));
    expect(
      JSON.parse(strFromU8(zip["campaign-plan.json"])).creative.concept,
    ).toBe("A three-shot linen jacket study.");
    expect(JSON.parse(strFromU8(zip["research-sources.json"])).demand.id).toBe(
      us.id,
    );
    expect(strFromU8(zip["captions.txt"])).toContain("Coast linen jacket");
    expect(Object.keys(zip).filter((p) => /\.(png|mp4)$/.test(p))).toEqual([]);
    await page.getByText("Recent ZIP exports", { exact: true }).click();
    await expect(page.getByText(/· revision [a-f0-9]{8}/)).toBeVisible();
    await page
      .getByRole("link", { name: "Open approved campaign plan" })
      .click();
    await expect(page.getByLabel("Campaign concept")).toHaveValue(
      "A three-shot linen jacket study.",
    );
    const endpoint = fixture.origin + "/api/brands/planner",
      inputs = record.planner.inputs;
    const draft = {
      action: "draft",
      ai: false,
      workspace,
      campaign,
      inputs,
      quantities: record.planner.quantities,
    };
    expect(
      (
        await page.request.post(endpoint, {
          data: { ...draft, inputs: { ...inputs, research: foreign.id } },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await page.request.post(endpoint, {
          data: { ...draft, workspace: other },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await page.request.post(endpoint, {
          data: draft,
          headers: { Origin: "https://other.example" },
        })
      ).status(),
    ).toBe(403);
    const stale = await page.request.post(endpoint, {
      data: {
        ...draft,
        action: "save",
        creative: record.planner.creative,
        mutation: randomUUID(),
        approved: true,
        revision: 0,
      },
    });
    expect(stale.status()).toBe(409);
    expect(
      Number(
        (
          await db.query(
            "select count(*) as n from brand_jobs where provider<>'dataforseo'",
          )
        ).rows[0].n,
      ),
    ).toBe(0);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("first product upload keeps the selected research when returning to the planner", async ({
  page,
}) => {
  test.setTimeout(90000);
  const fixture = await startMerchantFixture();
  try {
    await page.request.post(fixture.origin + "/auth/login", {
      form: {
        email: fixture.email,
        password: fixture.password,
        next: "/brands/dashboard",
      },
      maxRedirects: 0,
    });
    const workspace = (
      await (
        await page.request.post(fixture.origin + "/api/brands/workspace", {
          data: { action: "create", name: "First garment" },
        })
      ).json()
    ).id;
    const id = randomUUID(),
      observedAt = new Date().toISOString(),
      keyword = "wool coat";
    const r = {
      id,
      keyword,
      country: "GB",
      language: "en",
      source: "DataForSEO Labs",
      observedAt,
      seed: {
        keyword,
        volume: 400,
        intent: null,
        difficulty: null,
        updatedAt: null,
        months: [],
      },
      related: [],
    };
    await fixture.db.query(
      "insert into brand_jobs(id,workspace_id,user_id,request_key,operation,provider,kind,credits,estimate_micros,state,payload,result) values($1,$2,$3,$4,'fashion_demand_v1','dataforseo','research',1,100,'completed',$5,$6)",
      [
        id,
        workspace,
        alice,
        id,
        JSON.stringify({ keyword, country: "GB", language: "en" }),
        JSON.stringify({ report: r }),
      ],
    );
    await page.goto(
      fixture.origin + "/brands/intelligence/demand?workspace=" + workspace,
    );
    await page.getByLabel("Preferred campaign season").selectOption("winter");
    await page
      .getByRole("link", { name: "Plan a campaign for wool coat" })
      .click();
    await page.getByRole("link", { name: "Add product to campaign" }).click();
    await page.getByLabel("Product name").fill("Wool coat");
    await page
      .getByLabel("Upload an original photograph")
      .setInputFiles("public/editorial/holiday-party.webp");
    await page.getByLabel("I have commercial rights").check();
    await page.getByRole("button", { name: "Save product" }).click();
    await expect(page.getByLabel("Campaign season")).toHaveValue("winter");
    await expect(page.getByLabel("Target market")).toHaveValue(
      "United Kingdom",
    );
    await expect(page.getByRole("combobox", { name: "Demand report", exact: true })).toHaveValue(
      id,
    );
    const value = await page
      .getByRole("combobox", { name: "Product", exact: true })
      .inputValue();
    const row = (
      await fixture.db.query(
        "select id,asset_id from brand_products where id=$1 and workspace_id=$2",
        [value, workspace],
      )
    ).rows[0];
    expect(row.asset_id).toBeTruthy();
    await page.getByRole("button", { name: "Draft campaign plan" }).click();
    await expect(page.getByText("Measured search demand")).toBeVisible();
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});
