import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { strFromU8, unzipSync } from "fflate";
import sharp from "sharp";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

async function finishJob(page, label, finished) {
  await expect.poll(async () => {
    if (await finished.isVisible()) return true;
    const refresh = page.getByRole("button", { name: label, exact: true });
    if (await refresh.isVisible() && await refresh.isEnabled()) await refresh.click();
    return finished.isVisible();
  }, {timeout: 45000, intervals: [300, 750, 1200]}).toBe(true);
}

test("product to one approved look and a complete downloadable ad pack", async ({page}, info) => {
  test.setTimeout(180000);
  const fixture = await startMerchantFixture({mockProviders:true, mockMerchantPage:true, fixtureFalBudget:"10"});
  try {
    const dashboard = fixture.origin + "/brands/dashboard";
    await page.goto(dashboard);
    await expect(page).toHaveURL(/\/login\?next=/);
    await page.goto(fixture.origin + "/brands/pricing");
    await expect(page.getByRole("heading",{name:"Choose your studio access."})).toBeVisible();
    const login = await page.request.post(fixture.origin + "/auth/login", {
      form:{email:fixture.email,password:fixture.password,next:"/brands/dashboard"}, maxRedirects:0,
    });
    expect(login.status()).toBe(303);
    await page.goto(dashboard);
    await expect(page.getByRole("heading",{name:"Create a campaign"})).toBeVisible();
    await expect(page.getByRole("navigation",{name:"Workspace"}).getByRole("link")).toHaveCount(3);
    await expect(page.getByRole("link",{name:/AdRadar|AI Photography|Media tools/i})).toHaveCount(0);
    expect((await fixture.db.query("select id from brand_jobs")).rows).toHaveLength(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByAltText("Approved on-model look for an ivory blazer").evaluate(image => image.decode());
    await page.screenshot({path:info.outputPath("dashboard.png")});
    if (info.project.name === "mobile") {
      await page.getByRole("button",{name:"Upload photo"}).click();
      await page.getByLabel("Product photo",{exact:true}).setInputFiles("public/home-studio/ivory-blazer-upload.webp");
      await page.getByLabel("Product name",{exact:true}).fill("Ivory blazer");
      await page.getByRole("checkbox",{name:/use this product photo commercially/i}).check();
      await page.getByRole("button",{name:"Continue with photo"}).click();
    } else {
      await page.getByLabel("Product URL").fill("https://store.fixture.com/products/ivory-blazer");
      await page.getByRole("checkbox",{name:/own this product/i}).check();
      await page.getByRole("button",{name:"Import product"}).click();
    }
    await expect(page).toHaveURL(/campaign=[\w-]+/);
    const campaignURL = page.url(), params = new URL(campaignURL).searchParams;
    const workspace = params.get("workspace"), campaign = params.get("campaign");
    const retry = await page.request.post(fixture.origin+"/api/brands/workspace",{data:{action:"ensureFirstWorkspace"}});
    expect((await retry.json()).id).toBe(workspace);
    const look = page.getByRole("region", { name: "Create your on-model look" });
    await expect(look.getByRole("link", { name: "View billing" })).toBeVisible();
    // Replay the complimentary owner's unavailable estimate, then let the next GET read the real fixture quote.
    await page.route("**/api/brands/generate?**", async route => {
      const quotes = [{ key: "standard", credits: 1, estimatedUsd: 0.0398, enabled: false, reason: "Campaign generation is turned off in WearBrief." }];
      await route.fulfill({ json: { jobs: [], quotes, complimentary: true, generationCredits: 0 } });
    }, { times: 1 });
    await page.reload();
    await expect(look.getByText(/0 generation credits/)).toBeVisible();
    await expect(look.getByRole("link", { name: /pricing|billing/i })).toHaveCount(0);
    await look.getByRole("button", { name: "Check generation availability" }).click();
    await expect(look.getByRole("link", { name: "View billing" })).toBeVisible();
    expect((await fixture.db.query("select id from brand_jobs")).rows).toHaveLength(0);
    const order = randomUUID();
    await fixture.db.query("insert into brand_checkout_orders(id,owner_id,workspace_id,request_key,plan,price_id,list_cents,generation,research,workspace_limit) select $1,owner_id,id,gen_random_uuid(),'pro','price_fixture',29900,350,500,3 from brand_workspaces where id=$2",[order,workspace]);
    await fixture.db.query("select brand_confirm_payment($1,$2,$3,'cus_fixture',29900,$4)",[order,"cs_"+order,"pi_"+order,new Date().toISOString()]);
    await page.reload();
    await page.getByRole("checkbox",{name:/send this product photo for generation/i}).check();
    await page.getByRole("button",{name:"Generate on-model look"}).click();
    const approve = page.getByRole("button",{name:"Approve this look"});
    await finishJob(page,"Check status",approve);
    await page.reload();
    await expect(approve).toBeVisible();
    await approve.click();
    await expect(page.getByRole("heading",{name:"Your ad pack"})).toBeVisible();
    await page.getByRole("checkbox",{name:/use this look in the campaign video/i}).check();
    await page.getByRole("button",{name:"Prepare ad pack"}).click();
    const downloadButton = page.getByRole("button",{name:"Download ad pack"});
    await finishJob(page,"Check video status",downloadButton);
    await expect(page.getByLabel("Campaign video preview")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath("ad-pack.png")});
    const event = page.waitForEvent("download");
    await downloadButton.click();
    const downloaded = await event;
    expect(downloaded.suggestedFilename()).toMatch(/campaign\.zip$/);
    const files = unzipSync(await readFile(await downloaded.path()));
    const photo = JSON.parse(strFromU8(files["campaign-brief.json"])).sourceAssetId;
    expect(photo).toBeTruthy();
    for(const folder of ["image-ad","carousel"]) {
      const design = JSON.parse(strFromU8(files[folder+"/design.json"])).design;
      expect(design.brand).not.toBe("My studio");
      expect(design.cards.length).toBeGreaterThanOrEqual(folder === "carousel" ? 2 : 1);
      for(const [index,card] of design.cards.entries()) {
        expect(card.photo).toBe(photo);
        const image = await sharp(files[folder+"/card-"+(index+1)+".png"]).metadata();
        expect(image.format).toBe("png");
        expect(image.width).toBeGreaterThanOrEqual(1000);
      }
    }
    const videos = Object.keys(files).filter(name => name.endsWith(".mp4"));
    expect(videos).toHaveLength(1);
    expect(Buffer.from(files[videos[0]]).subarray(4,8).toString()).toBe("ftyp");
    await page.reload();
    await expect(downloadButton).toBeEnabled();
    const jobs = (await fixture.db.query("select payload from brand_jobs where workspace_id=$1",[workspace])).rows;
    expect(jobs).toHaveLength(2);
    expect(jobs.find(row => row.payload.model === "video-standard").payload.sourceId).toBe(photo);
    await page.goto(fixture.origin + "/brands/studio/image-ads?workspace="+workspace+"&campaign="+campaign);
    await expect(page).toHaveURL(campaignURL);
    await page.getByRole("navigation",{name:"Workspace"}).getByRole("link",{name:"Pricing"}).click();
    await expect(page.getByRole("heading",{name:"Pricing & billing"})).toBeVisible();
    await expect(page.getByRole("button",{name:"Billing portal"})).toBeVisible();
    const forbidden = await page.request.get(dashboard+"?workspace="+randomUUID()+"&campaign="+campaign);
    expect(forbidden.status()).toBe(404);
    expect(fixture.errors).toEqual([]);
  } finally { await fixture.close(); }
});
