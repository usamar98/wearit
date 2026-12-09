import { test, expect } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import sharp from "sharp";
import { strFromU8, unzipSync } from "fflate";
import { require as loadTypeScript } from "tsx/cjs/api";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";
import { bob, schema } from "../platform-fixture.mjs";
const { carouselDesign, defaultBrief, defaultKit, firstDesign } = loadTypeScript("../../src/lib/brands/content.ts", import.meta.url);
const { inspectStudioVideo } = loadTypeScript("../../src/lib/brands/video-media.ts", import.meta.url);

async function captureReview(page, locator, name) {
  const destination = process.env.WEARIT_STUDIO_EVIDENCE_DIR;
  if (!destination) return;
  await mkdir(destination, { recursive: true });
  await locator.scrollIntoViewIfNeeded();
  const { width, height } = page.viewportSize();
  const file = join(destination, `${name}-${width}x${height}.webp`);
  await sharp(await page.screenshot({ animations: "disabled" }))
    .webp({ quality: 75 })
    .toFile(file);
}

async function merchant(page, fixture) {
  const login = await page.request.post(fixture.origin + "/auth/login", {
    form: {
      email: fixture.email,
      password: fixture.password,
      next: "/brands/dashboard",
    },
    maxRedirects: 0,
  });
  expect(login.status()).toBe(303);
  const api = fixture.origin + "/api/brands/workspace";
  const create = await page.request.post(api, {
    data: { action: "create", name: "Garment lab" },
  });
  expect(create.status()).toBe(200);
  const workspace = (await create.json()).id,
    product = randomUUID(),
    order = randomUUID();
  await fixture.db.query(
    "insert into brand_checkout_orders(id,owner_id,workspace_id,request_key,plan,price_id,list_cents,generation,research,workspace_limit) select $1,owner_id,id,gen_random_uuid(),'pro','price_fixture',29900,350,500,3 from brand_workspaces where id=$2",
    [order, workspace],
  );
  await fixture.db.query(
    "select brand_confirm_payment($1,$2,$3,'cus_fixture',29900,$4)",
    [order, "cs_" + order, "pi_" + order, new Date().toISOString()],
  );
  const original = await page.request.post(
    fixture.origin + "/api/brands/assets?workspace=" + workspace,
    {
      multipart: {
        kind: "product",
        name: "Velvet evening dress",
        permission: "yes",
        file: {
          name: "reference.webp",
          mimeType: "image/webp",
          buffer: await readFile("public/editorial/holiday-party.webp"),
        },
      },
    },
  );
  expect(original.status()).toBe(201);
  const id = (await original.json()).id;
  const add = await page.request.post(api, {
    data: {
      workspace,
      id: product,
      action: "product",
      data: { name: "Velvet evening dress", asset_id: id },
    },
  });
  expect(add.status()).toBe(200);
  return workspace;
}
test("a saved AdRadar reference stays with its campaign and rejects another workspace's reference", async ({page}) => {
  const fixture = await startMerchantFixture();
  try {
    const workspace = await merchant(page, fixture);
    const [{ id: product }] = (await fixture.db.query("select id from brand_products where workspace_id=$1", [workspace])).rows;
    const campaign = randomUUID(), reference = randomUUID(), otherRef = randomUUID();
    const endpoint = fixture.origin + "/api/brands/workspace";
    const create = await page.request.post(endpoint, {data: {action:"campaign", workspace, id:campaign, product, name:"Winter launch", brief:defaultBrief}});
    expect(create.status()).toBe(200);
    const [{ id: other }] = (await fixture.db.query("select brand_create_workspace($1,'Other brand') as id", [bob])).rows;
    for (const [id, owner] of [[reference, workspace], [otherRef, other]]) {
      const ad = { id:"3100", platform:"meta", advertiser:"Reference atelier", retrieved:new Date().toISOString(), placements:[], source:"https://www.facebook.com/ads/library/?id=3100" };
      await fixture.db.query("insert into brand_ad_references(id,workspace_id,external_id,platform,ad,saved,retrieved_at) values($1,$2,'3100','meta',$3,true,now())", [id,owner,JSON.stringify(ad)]);
    }
    const attach = ref => page.request.post(endpoint, {data:{action:"attachResearch", workspace,campaign,reference:ref}});
    expect((await attach(otherRef)).status()).toBe(404);
    await page.goto(fixture.origin + "/brands/intelligence/saved?" + new URLSearchParams({workspace,campaign}));
    await page.getByRole("button", {name:"Add to this campaign"}).click();
    const references = page.getByRole("region", {name:"Campaign research"});
    const saved = references.getByRole("link", {name:"Reference atelier · Meta"});
    await expect(saved).toBeVisible();
    await saved.click();
    await expect(page.getByRole("heading", {name:"Advertisement research"})).toBeVisible();
    await expect(page.getByRole("link", {name:"Back to Winter launch"})).toBeVisible();
    expect((await attach(reference)).status()).toBe(200);
    const [{ brief }] = (await fixture.db.query("select brief from brand_campaigns where id=$1", [campaign])).rows;
    expect(brief.researchReferences.map(item=>item.id)).toEqual([reference]);
    expect((await fixture.db.query("select count(*)::int as n from brand_jobs")).rows[0].n).toBe(0);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

async function refreshResult(page) {
  await expect(
    page.getByRole("button", { name: "Check status" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Check status" }).click();
  await expect(
    page.getByRole("button", { name: "Approve for publication" }),
  ).toBeVisible();
}

test("approved desk photography carries the selected model and brief into the campaign video", async ({ page }) => {
  test.setTimeout(150000);
  const fixture = await startMerchantFixture({ mockProviders: true, fixtureFalBudget: "10" });
  try {
    const workspace = await merchant(page, fixture);
    const product = (await fixture.db.query("select id,asset_id from brand_products where workspace_id=$1", [workspace])).rows[0];
    const upload = await page.request.post(fixture.origin + "/api/brands/assets?workspace=" + workspace, {
      multipart: { kind: "model", name: "Reference model", permission: "yes", file: {
        name: "model.webp", mimeType: "image/webp", buffer: await readFile("public/home-studio/ivory-blazer-model.webp"),
      } },
    });
    expect(upload.status()).toBe(201);
    const campaign = randomUUID();
    const desk = { format: "runway", modelId: (await upload.json()).id, hook: "Start on the embroidered cuff.",
      location: "A daylight studio.", prompt: "Follow the garment as the model turns.", ratio: "9:16", duration: 19 };
    const create = await page.request.post(fixture.origin + "/api/brands/workspace", { data: {
      action: "deskCampaign", workspace, campaign, product: product.id, asset: product.asset_id, name: "Velvet evening dress",
      existingProduct: true, brief: { ...defaultBrief, desk, outputs: ["Video"], format: "Stories & Reels" },
    } });
    expect(create.ok()).toBeTruthy();
    await page.goto(fixture.origin + "/brands/studio/photography?" + new URLSearchParams({ workspace, campaign }));
    await expect(page.getByLabel("Authorized model reference")).toHaveValue(desk.modelId);
    await expect(page.getByRole("combobox", { name: "Aspect ratio", exact: true })).toHaveValue(desk.ratio);
    await page.getByRole("checkbox", { name: /I have permission to send/ }).check();
    await page.getByRole("button", { name: "Generate photograph" }).click();
    await page.getByRole("button", { name: "Check status" }).click();
    await page.getByRole("button", { name: "Approve and use as campaign photo" }).click();
    const onward = page.getByRole("link", { name: "Continue to runway walk" });
    await expect(onward).toBeVisible();
    const photo = new URL(await onward.getAttribute("href"), fixture.origin).searchParams.get("source");
    expect(photo).not.toBe(product.asset_id);
    await expect.poll(async () => (await fixture.db.query("select brief from brand_campaigns where id=$1", [campaign])).rows[0].brief.sourceAssetId).toBe(photo);
    await onward.click();
    await expect(page.getByLabel("Approved starting image")).toHaveValue(photo);
    await expect(page.getByLabel("Ad prompt", { exact: true })).toHaveValue(desk.prompt);
    await expect(page.getByLabel("Ad duration")).toHaveValue("19");
    await page.getByRole("checkbox", { name: /I have permission to send/ }).check();
    await page.getByRole("checkbox", { name: /I confirm the premium/ }).check();
    await page.getByRole("checkbox", { name: /Generate one 19-second ad/ }).check();
    await page.getByRole("button", { name: "Generate 19-second custom ad" }).click();
    const approve = page.getByRole("button", { name: "Approve for publication" });
    const check = page.getByRole("button", { name: "Check status" });
    await expect.poll(async () => {
      if (await check.isVisible() && await check.isEnabled()) await check.click();
      return approve.isVisible();
    }, { timeout: 45000 }).toBe(true);
    const [job] = (await fixture.db.query("select payload,result from brand_jobs where workspace_id=$1 and operation='product-video'", [workspace])).rows;
    expect(job.payload).toMatchObject({ campaignId: campaign, sourceId: photo, videoRatio: "9:16", durationSeconds: 19, adPrompt: desk.prompt });
    expect(job.payload.videoDirection).toContain(desk.location);
    expect(job.payload.videoDirection).toContain(desk.hook);
    const [video] = (await fixture.db.query("select metadata from brand_assets where id=$1", [job.result.assetId])).rows;
    expect(video.metadata).toMatchObject({ sourceId: photo, campaignId: campaign, ratio: "9:16", width: 1080, height: 1920 });
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("private cutouts and photo upscales reserve credits, require approval and download verified pixels",async({page})=>{
  test.setTimeout(120000);
  const fixture=await startMerchantFixture({mockProviders:true});
  try {
    const workspace=await merchant(page,fixture), campaign=randomUUID();
    const product=(await fixture.db.query("select * from brand_products where workspace_id=$1",[workspace])).rows[0];
    const create=await page.request.post(fixture.origin+"/api/brands/workspace",{data:{action:"campaign",workspace,id:campaign,product:product.id,name:"Utility test",brief:defaultBrief}});
    expect(create.ok()).toBeTruthy();
    for(const [tool,action,link,mime,credits] of [
      ["background-remove","Remove background","Download transparent PNG","image/png",1],
      ["image-upscale","Upscale photo","Download photo","image/jpeg",3],
    ]){
      const params=new URLSearchParams({workspace,campaign,product:product.id,source:product.asset_id,tool});
      await page.goto(fixture.origin+"/brands/studio/media-tools?"+params);
      await expect(page.getByLabel("Approved starting photo")).toHaveValue(product.asset_id);
      await page.getByRole("checkbox",{name:/I have permission to send/}).check();
      await page.getByRole("checkbox",{name:/Generate one output using/}).check();
      await page.getByRole("button",{name:action,exact:true}).click();
      await refreshResult(page);
      const job=(await fixture.db.query("select id,credits,payload,result from brand_jobs where workspace_id=$1 and operation=$2",[workspace,tool])).rows[0];
      expect(job.credits).toBe(credits);
      expect(job.payload.campaignId).toBe(campaign);
      expect(job.payload.sourceId).toBe(product.asset_id);
      const assetUrl=fixture.origin+"/api/brands/assets/"+job.result.assetId+"?workspace="+workspace+"&download=1";
      expect((await page.request.get(assetUrl)).status()).toBe(409);
      await page.getByRole("button",{name:"Approve for publication",exact:true}).click();
      await expect(page.getByRole("link",{name:link,exact:true})).toBeVisible();
      const file=await page.request.get(assetUrl);
      expect(file.headers()["content-type"]).toContain(mime);
      const result=sharp(await file.body());
      const meta=await result.metadata();
      if(tool==="background-remove"){
        expect(meta.hasAlpha).toBe(true);
        const alpha=await result.extractChannel("alpha").raw().toBuffer();
        expect(alpha.some(v=>v<255)).toBeTruthy();
      } else {
        expect(meta.width).toBe(job.payload.utilitySource.width*2);
        expect(meta.height).toBe(job.payload.utilitySource.height*2);
      }
    }
    const output=await page.request.get(fixture.origin+"/api/brands/campaign-package?"+new URLSearchParams({workspace,campaign}));
    expect((await output.json()).assets.map(a=>a.mime)).toContain("image/png");
    const oversized=await page.request.post(fixture.origin+"/api/brands/assets?workspace="+workspace,{multipart:{
      kind:"product",name:"Oversized source",permission:"yes",file:{name:"large.png",mimeType:"image/png",
        buffer:await sharp({create:{width:1200,height:1000,channels:3,background:"white"}}).png().toBuffer()},
    }});
    expect(oversized.status()).toBe(201);
    const sourceAssetId=(await oversized.json()).id, productId=randomUUID();
    const added=await page.request.post(fixture.origin+"/api/brands/workspace",{data:{action:"product",workspace,id:productId,data:{name:"Oversized source",asset_id:sourceAssetId}}});
    expect(added.ok()).toBeTruthy();
    const refused=await page.request.post(fixture.origin+"/api/brands/generate",{data:{workspaceId:workspace,requestKey:randomUUID(),productId,sourceAssetId,
      model:"image-upscale",rightsConfirmed:true,confirmCredits:3,confirmUsd:0.12}});
    expect(refused.status()).toBe(400);
    expect((await refused.json()).error).toMatch(/1 megapixel/);
    expect((await fixture.db.query("select count(*)::int n from brand_jobs where workspace_id=$1",[workspace])).rows[0].n).toBe(2);
    expect(fixture.errors).toEqual([]);
  }finally{await fixture.close();}
});

test("named campaign design variants reopen independently and download together", async ({page})=>{
  test.setTimeout(90000);
  const fixture=await startMerchantFixture();
  try {
    const workspace=await merchant(page,fixture), campaign=randomUUID();
    const product=(await fixture.db.query("select * from brand_products where workspace_id=$1",[workspace])).rows[0];
    const api=fixture.origin+"/api/brands/workspace";
    expect((await page.request.post(api,{data:{action:"campaign",workspace,id:campaign,product:product.id,name:"Knitwear drop",brief:defaultBrief}})).ok()).toBeTruthy();
    const primary=firstDesign(defaultKit,product,defaultBrief);
    expect((await page.request.post(api,{data:{action:"design",workspace,id:campaign,revision:0,approved:true,design:primary}})).ok()).toBeTruthy();
    const overview=fixture.origin+"/brands/campaigns?"+new URLSearchParams({workspace,campaign});
    for(const [kind,label] of [["image ad","Fabric detail"],["carousel","Three looks"]]){
      await page.goto(overview);
      await page.getByRole("link",{name:"Add "+kind+" variation",exact:true}).click();
      await expect(page).toHaveURL(/variant=2/);
      await page.getByLabel("Variation name").fill(label);
      await page.getByRole("button",{name:"Approve design",exact:true}).click();
      await expect(page.getByRole("button",{name:"Approved",exact:true})).toBeVisible();
      await page.reload();
      await expect(page.getByLabel("Variation name")).toHaveValue(label);
      await expect(page.getByRole("button",{name:"Approved",exact:true})).toBeVisible();
    }
    await page.goto(overview);
    await expect(page.getByRole("link",{name:"Fabric detail",exact:true})).toBeVisible();
    await expect(page.getByRole("link",{name:"Three looks",exact:true})).toBeVisible();
    const pending=page.waitForEvent("download");
    await page.getByRole("button",{name:"Download campaign ZIP",exact:true}).click();
    const zip=unzipSync(await readFile(await (await pending).path()));
    const review = strFromU8(zip["index.html"]), placements = strFromU8(zip["placements.csv"]);
    for(const [folder,variant,count] of [["image-ad",1,1],["image-ad-2-Fabric-detail",2,1],["carousel-2-Three-looks",2,3]]){
      const record=JSON.parse(strFromU8(zip[folder+"/design.json"]));
      expect(record.variant).toBe(variant);
      expect(review).toContain(folder+"/card-1.png");
      expect(placements).toContain(folder+"/card-1.png");
      expect(record.design.cards).toHaveLength(count);
      for(let i=1;i<=count;i++) expect(zip[folder+"/card-"+i+".png"].length).toBeGreaterThan(100);
    }
    expect(fixture.errors).toEqual([]);
  } finally {await fixture.close();}
});

test("direct Carousel ads keeps the existing image safe until format storage is available", async ({ page }) => {
  test.setTimeout(90000);
  const migration = await readFile("supabase/migrations/20261207230330_brand_campaign_packages.sql", "utf8");
  expect(schema).toContain(migration);
  const fixture = await startMerchantFixture({ schemaSql: schema.slice(0, schema.indexOf(migration)) });
  try {
    const workspace = await merchant(page, fixture);
    const product = (await fixture.db.query("select * from brand_products where workspace_id=$1", [workspace])).rows[0];
    const direct = fixture.origin + "/brands/studio/carousel-ads";
    const newCampaign = randomUUID();
    const created = await page.request.post(fixture.origin + "/api/brands/workspace", {
      data: { action: "campaign", workspace, id: newCampaign, product: product.id, name: "Velvet carousel", brief: defaultBrief },
    });
    expect(created.ok()).toBe(true);
    await page.goto(direct + "?" + new URLSearchParams({ workspace, campaign: newCampaign }));
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("Draft saved.", { exact: true })).toBeVisible();
    const newDraft = (await fixture.db.query("select design from brand_campaigns where id=$1", [newCampaign])).rows[0];
    expect(newDraft.design.cards).toHaveLength(3);
    await page.reload();
    await expect(page.getByText(/Card 1 of 3/)).toBeVisible();

    const template = page.getByRole("combobox", { name: /^Template\b/ });
    const before = await template.inputValue();
    await page.getByRole("button", { name: "Compare layouts", exact: true }).click();
    const comparison = page.getByRole("region", { name: "Layout comparison" });
    await expect(comparison.locator("canvas:visible")).toHaveCount(3);
    await comparison.getByRole("button").nth(1).click();
    await expect(template).not.toHaveValue(before);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(template).toHaveValue(before);
    const storyboard = page.getByRole("navigation", { name: "Carousel storyboard" });
    await storyboard.getByRole("button").nth(1).click();
    await expect(page.getByText(/Card 2 of 3/)).toBeVisible();

    const campaign = randomUUID();
    const image = firstDesign(defaultKit, product, defaultBrief);
    image.cards[0].title = "The original velvet ad";
    await fixture.db.query(
      "insert into brand_campaigns(id,workspace_id,product_id,name,brief,design) values ($1,$2,$3,'Evening collection',$4,$5)",
      [campaign, workspace, product.id, JSON.stringify(defaultBrief), JSON.stringify(image)],
    );
    const setAccess = state => fixture.db.query(
      "update brand_entitlements set state=$1 where id in (select id from brand_checkout_orders where workspace_id=$2)",
      [state, workspace],
    );
    await setAccess("on_hold");
    await page.goto(direct);
    await expect(page.getByRole("heading", { name: "Carousel ads", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "View business plans" })).toHaveAttribute("href", "/brands/billing?workspace=" + workspace);
    await expect(page.getByRole("button", { name: "Save draft" })).toHaveCount(0);
    await setAccess("active");
    await page.goto(direct);
    await expect(page.getByRole("heading", { name: "Carousel ads", exact: true })).toBeVisible();
    await expect(page.getByText(/already has a saved image ad/i)).toBeVisible();
    const edit = await page.request.post(fixture.origin + "/api/brands/workspace", {
      data: { action: "design", workspace, id: campaign, revision: 0, approved: false, design: carouselDesign(image, product) },
    });
    expect(edit.status()).toBe(409);
    const existing = (await fixture.db.query("select design,revision from brand_campaigns where id=$1", [campaign])).rows[0];
    expect(existing).toEqual({ design: image, revision: 0 });

    await page.goto(fixture.origin + "/brands/studio/image-ads");
    await expect(page.getByRole("img", { name: "Advertisement preview for The original velvet ad" })).toBeVisible();
    await page.getByRole("button", { name: "Approve design" }).click();
    await expect(page.getByRole("button", { name: "Approved", exact: true })).toBeVisible();
    const exportFormat = (kind, revision) => page.request.post(fixture.origin + "/api/brands/workspace", {
      data: { action: "export", workspace, id: campaign, revision, format: "png", kind },
    });
    expect((await exportFormat("image", 1)).status()).toBe(200);
    expect((await exportFormat("carousel", 1)).status()).toBe(409);
    expect((await exportFormat("image", 0)).status()).toBe(409);

    const campaignParams = new URLSearchParams({ workspace, campaign }).toString();
    await page.goto(fixture.origin + "/brands/campaigns?" + campaignParams);
    await expect(page.getByRole("heading", { name: "Evening collection", exact: true })).toBeVisible();
    await expect(page.getByText(/Campaign ZIP downloads.*database update/i)).toBeVisible();
    await expect(page.getByRole("link", { name: "Open carousel editor" })).toHaveAttribute("href", "/brands/studio/carousel-ads?" + campaignParams);
    await expect(page.getByRole("link", { name: "Open image ad editor" })).toHaveAttribute("href", "/brands/studio/image-ads?" + campaignParams);
    await expect(page.getByRole("button", { name: "Download campaign ZIP" })).toHaveCount(0);
    expect((await page.request.get(fixture.origin + "/api/brands/campaign-package?" + campaignParams)).status()).toBe(503);

    await fixture.db.exec(migration);
    await page.goto(direct);
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("Draft saved.", { exact: true })).toBeVisible();
    const versions = await fixture.db.query("select kind,design from brand_campaign_designs where campaign_id=$1 order by kind", [campaign]);
    expect(versions.rows.map(row => row.kind)).toEqual(["carousel", "image"]);
    expect(versions.rows[0].design.cards).toHaveLength(3);
    expect(versions.rows[1].design).toEqual(image);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("a photo handoff that finishes late respects a newer sidebar selection", async ({ page, isMobile }) => {
  const fixture = await startMerchantFixture();
  const finishSave = Promise.withResolvers();
  const finishSettings = Promise.withResolvers();
  try {
    const workspace = await merchant(page, fixture);
    await page.route(url => url.pathname === "/brands/settings", async route => {
      if (route.request().headers().rsc === "1") await finishSettings.promise;
      await route.continue();
    });
    await page.goto(fixture.origin + "/brands/assets?workspace=" + workspace);
    await page.route("**/api/brands/workspace", async route => {
      const response = await route.fetch();
      await finishSave.promise;
      await route.fulfill({ response });
    }, { times: 1 });
    await page.getByRole("button", { name: "Create image ad", exact: true }).click();
    await expect(page.getByRole("button", { name: "Preparing campaign…" })).toBeDisabled();
    if (isMobile) await page.getByRole("button", { name: "Workspace menu" }).tap();
    await page.getByRole("complementary", { name: "Studio tools" }).getByRole("link", { name: "Settings", exact: true }).click();
    const pending = page.getByRole("status", { name: "Opening Settings" });
    await expect(pending).toBeVisible();
    finishSave.resolve();
    // Let the old form process its successful save while the new destination is still waiting.
    await expect(page.locator("button").filter({ hasText: /^Create image ad$/ })).toBeEnabled();
    await expect(pending).toBeVisible();
    finishSettings.resolve();
    await expect(page).toHaveURL(fixture.origin + "/brands/settings?workspace=" + workspace);
    await expect(page.getByRole("heading", { name: "Your workspaces" })).toBeVisible();
    expect(fixture.errors).toEqual([]);
  } finally {
    finishSave.resolve();
    finishSettings.resolve();
    await fixture.close();
  }
});

test("the asset library opens a photo tool with the approved garment already selected", async ({ page }) => {
  const fixture = await startMerchantFixture();
  try {
    const workspace = await merchant(page, fixture);
    const { rows: [product] } = await fixture.db.query("select id,asset_id from brand_products where workspace_id=$1", [workspace]);
    await page.goto(fixture.origin + "/brands/assets?workspace=" + workspace);
    await page.getByText("Photo tools", { exact: true }).click();
    await page.getByRole("button", { name: "Remove background", exact: true }).click();
    await expect(page).toHaveURL(url => url.pathname === "/brands/studio/media-tools"
      && url.searchParams.get("tool") === "background-remove" && url.searchParams.get("source") === product.asset_id
      && url.searchParams.get("workspace") === workspace && Boolean(url.searchParams.get("campaign")));
    await expect(page.getByLabel("Approved starting photo")).toHaveValue(product.asset_id);
    const campaign = new URL(page.url()).searchParams.get("campaign");
    expect((await fixture.db.query("select product_id from brand_campaigns where id=$1", [campaign])).rows[0].product_id).toBe(product.id);
    expect((await fixture.db.query("select count(*)::int n from brand_jobs")).rows[0].n).toBe(0);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("one approved photograph becomes an image ad, carousel and film in one campaign ZIP", async ({ page }) => {
  test.setTimeout(150000);
  const fixture = await startMerchantFixture({ mockProviders: true, mockCopy: true });
  try {
    const workspace = await merchant(page, fixture);
    await page.goto(fixture.origin + "/brands/studio/photography?workspace=" + workspace);
    await page.getByLabel(/I have permission to send/).check();
    await page.getByRole("button", { name: "Generate photograph" }).click();
    await refreshResult(page);
    await page.getByRole("button", { name: "Approve for publication" }).click();
    const handoff = page.getByRole("button", { name: "Create image ad", exact: true });
    const releaseSave = Promise.withResolvers();
    await page.route("**/api/brands/workspace", async route => {
      if (route.request().postDataJSON()?.action !== "campaignFromPhoto") return route.fallback();
      await releaseSave.promise;
      await route.fulfill({ status: 503, json: { error: "Campaign save is temporarily unavailable." } });
    }, { times: 1 });
    await handoff.click();
    try {
      await expect(page.getByRole("button", { name: "Preparing campaign…" })).toBeDisabled();
      await expect(page.getByRole("button", { name: "Build carousel" })).toBeDisabled();
      await expect(page).toHaveURL(/\/studio\/photography\?/);
    } finally {
      releaseSave.resolve();
    }
    await expect(page.getByRole("alert").filter({ hasText: "Campaign save is temporarily unavailable." })).toBeVisible();
    await handoff.click();
    await expect(page).toHaveURL(/\/brands\/studio\/image-ads\?/);
    const params = new URL(page.url()).searchParams;
    const campaign = params.get("campaign");
    const photo = params.get("source");
    const approved = await fixture.db.query("select id from brand_assets where workspace_id=$1 and kind='image' and approved", [workspace]);
    expect(approved.rows).toEqual([{ id: photo }]);
    expect(campaign).toBeTruthy();
    const overview = fixture.origin + "/brands/campaigns?" + new URLSearchParams({ workspace, campaign });

    await page.getByText("Campaign copy and video script", { exact: true }).click();
    await page.getByRole("button", { name: /Suggest campaign copy/ }).click();
    await expect(page.getByRole("button", { name: "Use product introduction" })).toBeVisible();
    await page.getByRole("button", { name: "Use styling question" }).click();
    await expect(page.getByRole("img", { name: "Advertisement preview for How would you style the Velvet evening dress?" })).toBeVisible();
    expect((await fixture.db.query("select state,credits from brand_jobs where operation='campaign.copy'")).rows).toEqual([{state:"completed",credits:1}]);

    async function approveDesign() {
      await page.getByRole("button", { name: "Approve design" }).click();
      await expect(page.getByRole("button", { name: "Approved", exact: true })).toBeVisible();
    }
    await approveDesign();
    const original = (await fixture.db.query("select asset_id from brand_products where workspace_id=$1", [workspace])).rows[0].asset_id;
    const selectPhoto = asset => page.request.post(fixture.origin + "/api/brands/workspace", {
      data: { action: "selectCampaignPhoto", workspace, campaign, asset },
    });
    const selection = await selectPhoto(original);
    expect(selection.status(), await selection.text()).toBe(200);
    expect((await selectPhoto(randomUUID())).status()).toBe(409);
    const studio = path => fixture.origin + "/brands/studio/" + path + "?" + new URLSearchParams({ workspace, campaign });
    await page.goto(studio("image-ads"));
    await expect(page.getByRole("combobox", { name: "Photograph", exact: true })).toHaveValue(photo);
    await page.goto(studio("carousel-ads"));
    await expect(page.getByRole("combobox", { name: "Photograph", exact: true })).toHaveValue(original);
    expect((await selectPhoto(photo)).ok()).toBe(true);
    await page.goto(studio("video-ads"));
    await expect(page.getByLabel("Approved starting image")).toHaveValue(photo);
    await page.goto(overview);
    const approvedPhoto = page.getByRole("listitem").filter({
      has: page.getByRole("img", { name: "Velvet evening dress photograph", exact: true }),
    });
    await approvedPhoto.getByText("Photo tools", {exact:true}).click();
    await approvedPhoto.getByRole("link", {name:"Use as photography reference"}).click();
    await expect(page.getByRole("combobox", {name:"Starting photograph", exact:true})).toHaveValue(photo);
    await page.goto(overview);
    await approvedPhoto.getByRole("link", { name: "Build carousel", exact: true }).click();
    await expect(page).toHaveURL(/\/brands\/studio\/carousel-ads\?/);
    expect(new URL(page.url()).searchParams.get("source")).toBe(photo);
    const viewportWidth = page.viewportSize().width;
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewportWidth);
    await approveDesign();
    await page.goto(overview);
    await approvedPhoto.getByRole("link", { name: "Create a fashion video ad", exact: true }).click();
    await expect(page.getByLabel("Approved starting image")).toHaveValue(photo);
    await page.getByRole("button", { name: /Quick motion clip/ }).click();
    await page.getByLabel("Camera movement").selectOption("Fabric movement");
    await page.getByLabel("Motion direction").fill("Let the velvet hem settle in place.");
    await page.getByLabel(/I have permission to send/).check();
    await page.getByRole("checkbox", { name: /Generate one five-second video/ }).check();
    await page.getByRole("button", { name: "Generate film" }).click();
    await refreshResult(page);
    await page.getByRole("button", { name: "Approve for publication" }).click();
    await expect(page.getByRole("link", { name: "Download MP4" })).toBeVisible();
    const film = await fixture.db.query("select payload->>'sourceId' as source, payload->>'campaignId' as campaign, payload->>'motionPrompt' as direction from brand_jobs where operation='product-video'");
    expect(film.rows).toEqual([{ source: photo, campaign, direction: "Let the velvet hem settle in place." }]);
    await page.getByRole("link", { name: "Back to campaign workflow" }).click();
    await expect(page).toHaveURL(fixture.origin + "/brands/dashboard?" + new URLSearchParams({ workspace, campaign }));
    const workflow = page.getByRole("region", { name: "Campaign workflow" });
    await expect(workflow.locator('[aria-current="step"]')).toContainText("Download the campaign");
    const downloading = page.waitForEvent("download");
    await workflow.getByRole("button", { name: "Download campaign ZIP" }).click();
    const download = await downloading;
    const files = unzipSync(await readFile(await download.path()));
    const manifest = JSON.parse(strFromU8(files["asset-files.json"]));
    const photoResponse = await page.request.get(fixture.origin + "/api/brands/assets/" + photo + "?workspace=" + workspace + "&download=1");
    expect(Buffer.from(files[manifest[photo]])).toEqual(await photoResponse.body());
    for (const format of ["image-ad", "carousel"]) {
      const { design } = JSON.parse(strFromU8(files[format + "/design.json"]));
      const cards = design.cards;
      if (format === "carousel") expect(cards.length).toBeGreaterThan(1);
      else expect(cards).toHaveLength(1);
      for (const [index, card] of cards.entries()) {
        expect(card.photo).toBe(photo);
        expect((await sharp(files[format + "/card-" + (index + 1) + ".png"]).metadata()).format).toBe("png");
      }
    }
    const video = Object.keys(files).find((path) => path.startsWith("videos/") && path.endsWith(".mp4"));
    expect(Buffer.from(files[video])).toEqual(await readFile("tests/fixtures/brand-sample.mp4"));
    expect(strFromU8(files["advertising-copy.txt"])).toContain("Velvet");
    expect(JSON.parse(strFromU8(files["campaign-brief.json"])).sourceAssetId).toBe(photo);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("MiniMax rejects a short quote for a long ad and resumes the same five-second render", async ({ page }) => {
  test.setTimeout(90000);
  const fixture = await startMerchantFixture({ mockProviders: true, fixtureFalBudget: "10" });
  try {
    const workspace = await merchant(page, fixture);
    const product = (await fixture.db.query("select id,asset_id from brand_products where workspace_id=$1", [workspace])).rows[0];
    const api = fixture.origin + "/api/brands/generate";
    const history = await page.request.get(api + "?workspace=" + workspace);
    expect(history.ok()).toBe(true);
    const quote = (await history.json()).quotes.find(item => item.key === "video-minimax" && item.durationSeconds === 5);
    expect(quote).toMatchObject({ enabled: true, credits: 20, estimatedUsd: 0.961 });
    const brief = {
      workspaceId: workspace, productId: product.id, sourceAssetId: product.asset_id,
      model: "video-minimax", adPrompt: "Move slowly toward the sleeve and hold on the velvet texture.",
      durationSeconds: 5, confirmUsd: quote.estimatedUsd, confirmCredits: quote.credits,
      rightsConfirmed: true, confirmVideo: true, confirmPremium: true, requestKey: randomUUID(),
    };
    const changed = await page.request.post(api, { data: { ...brief, requestKey: randomUUID(), durationSeconds: 30 } });
    expect(changed.status()).toBe(400);
    const jobs = () => fixture.db.query("select id from brand_jobs where workspace_id=$1", [workspace]);
    expect((await jobs()).rows).toHaveLength(0);
    const submit = await page.request.post(api, { data: brief });
    expect(submit.ok()).toBe(true);
    const { job } = await submit.json();
    const replay = await page.request.post(api, { data: brief });
    expect(replay.ok()).toBe(true);
    expect((await replay.json()).job.id).toBe(job.id);
    let completed;
    await expect.poll(async () => {
      const refreshed = await page.request.post(api, { data: { action: "refresh", workspaceId: workspace, jobId: job.id } });
      expect(refreshed.ok()).toBe(true);
      completed = (await refreshed.json()).job;
      return completed.state;
    }, { timeout: 30000, intervals: [200, 500, 900] }).toBe("completed");
    expect((await jobs()).rows).toEqual([{ id: job.id }]);
    expect(completed).toMatchObject({ durationSeconds: 5, sourceId: product.asset_id, modelKey: "video-minimax" });
    const clip = await page.request.get(fixture.origin + "/api/brands/assets/" + completed.assetId + "?workspace=" + workspace);
    expect(clip.ok()).toBe(true);
    const info = inspectStudioVideo(await clip.body());
    expect(info.pictureDurationSeconds).toBeCloseTo(5, 1);
    expect(info.hasAudio).toBe(true);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("MiniMax uses one brief and the chosen duration and exports a 30-second campaign ad", async ({ page }) => {
  test.setTimeout(150000);
  const fixture = await startMerchantFixture({ mockProviders: true, fixtureFalBudget: "10" });
  try {
    const workspace = await merchant(page, fixture);
    const { asset_id: source } = (await fixture.db.query("select asset_id from brand_products where workspace_id=$1", [workspace])).rows[0];
    const campaignResponse = await page.request.post(fixture.origin + "/api/brands/workspace", {
      data: { action: "campaignFromPhoto", workspace, asset: source },
    });
    expect(campaignResponse.ok()).toBe(true);
    const { id: campaign } = await campaignResponse.json();
    await page.goto(fixture.origin + "/brands/studio/video-ads?" + new URLSearchParams({ workspace, campaign, source, format: "minimax" }));
    await expect(page.getByRole("button", { name: /Custom ad from a prompt/ })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByLabel("Approved starting image")).toHaveValue(source);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    const duration = page.getByLabel("Ad duration");
    const prompt = page.getByLabel("Ad prompt", { exact: true });
    await expect(duration.locator("option")).toHaveCount(26);
    await expect(page.getByRole("button", { name: "Generate 15-second custom ad" })).toBeDisabled();
    await prompt.fill("Track the dress through soft daylight, then settle on the sleeve.");
    const rights = page.getByRole("checkbox", { name: /I have permission to send/ });
    const premium = page.getByRole("checkbox", { name: /I confirm the premium/ });
    for (const [seconds, estimate, cap] of [["5", "$0.801", "$0.961"], ["17", "$2.7234", "$3.0434"], ["30", "$4.806", "$5.126"]]) {
      await duration.selectOption(seconds);
      await expect(page.getByText(/Estimated provider cost/)).toContainText(estimate);
      await expect(page.getByText(/Maximum provider reservation/)).toContainText(cap);
      await expect(premium).not.toBeChecked();
      await premium.check();
    }
    await prompt.fill("Follow the model through soft daylight. Finish with a close view of the sleeve.");
    await expect(premium).not.toBeChecked();
    await rights.check();
    await premium.check();
    const confirm = page.getByRole("checkbox", { name: /Generate one 30-second ad/ });
    const generate = page.getByRole("button", { name: "Generate 30-second custom ad" });
    const requestKeys = [];
    await page.route("**/api/brands/generate", async route => {
      const request = route.request();
      if (request.method() === "POST" && request.postDataJSON()?.model === "video-minimax") {
        requestKeys.push(request.postDataJSON().requestKey);
        if (requestKeys.length === 1) {
          return route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: "Review the generation quote again." }) });
        }
      }
      await route.continue();
    });
    await confirm.check();
    await generate.click();
    await expect(page.getByRole("alert").filter({ hasText: "Review the generation quote again." })).toBeVisible();
    await expect(confirm).not.toBeChecked();
    await rights.check();
    await premium.check();
    await confirm.check();
    await generate.click();
    const check = page.getByRole("button", { name: "Check status" });
    await expect(check).toBeVisible();
    expect(requestKeys).toHaveLength(2);
    expect(requestKeys[1]).toBe(requestKeys[0]);
    await page.reload();
    const approve = page.getByRole("button", { name: "Approve for publication" });
    await expect.poll(async () => {
      if (await check.isVisible() && await check.isEnabled()) await check.click();
      return approve.isVisible();
    }, { timeout: 45000, intervals: [300, 700, 1000] }).toBe(true);
    const film = page.getByLabel("Generated product film", { exact: true });
    await expect.poll(() => film.evaluate(video => video.duration)).toBeCloseTo(30, 0);
    await approve.click();
    const mp4 = page.getByRole("link", { name: "Download MP4" });
    await expect(mp4).toBeVisible();
    const assetId = new URL(await mp4.getAttribute("href"), fixture.origin).pathname.split("/").pop();
    await page.getByRole("link", { name: "Open campaign package" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download campaign ZIP" }).click();
    const archive = unzipSync(await readFile(await (await download).path()));
    const files = JSON.parse(strFromU8(archive["asset-files.json"]));
    expect(files[assetId]).toMatch(/^videos\/.+\.mp4$/);
    const response = await page.request.get(fixture.origin + "/api/brands/assets/" + assetId + "?workspace=" + workspace + "&download=1");
    expect(response.ok()).toBe(true);
    expect(Buffer.from(archive[files[assetId]])).toEqual(await response.body());
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("15-second fashion ads use the campaign photo, quoted format and approved video in the ZIP", async ({ page }) => {
  test.setTimeout(150000);
  const fixture = await startMerchantFixture({ mockProviders: true, fixtureFalBudget: "10" });
  try {
    const workspace = await merchant(page, fixture);
    const product = (await fixture.db.query("select id,asset_id from brand_products where workspace_id=$1", [workspace])).rows[0];
    const campaignResponse = await page.request.post(fixture.origin + "/api/brands/workspace", {
      data: { action: "campaignFromPhoto", workspace, asset: product.asset_id },
    });
    expect(campaignResponse.ok()).toBe(true);
    const { id: campaign } = await campaignResponse.json();
    const params = new URLSearchParams({ workspace, campaign, source: product.asset_id });
    const url = fixture.origin + "/brands/studio/video-ads?" + params;
    await page.goto(url);
    const runway = page.getByRole("button", { name: /Runway walk/ });
    await expect(runway).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByLabel("Approved starting image")).toHaveValue(product.asset_id);
    const photographer = page.getByRole("link", { name: "Create an on-model photo", exact: true });
    await photographer.click();
    await expect(page.getByLabel("Photography style")).toHaveValue("On-model");
    await expect(page.getByRole("combobox", { name: "Product", exact: true })).toHaveValue(product.id);
    expect(new URL(page.url()).searchParams.get("campaign")).toBe(campaign);
    await page.goto(url);
    const storyboard = page.getByRole("region", { name: "Shot plan" });
    await expect(storyboard.getByRole("listitem")).toHaveCount(3);
    await expect(storyboard).toContainText("11–15s");
    await page.getByRole("button", { name: /Editorial model showcase/ }).click();
    await expect(storyboard).toContainText("Show the fabric");
    await runway.click();
    const script = "Meet our velvet evening dress. Discover the new collection today.";
    const assets = [];
    for (const direction of ["runway", "product-intro"]) {
      if (direction === "product-intro") {
        await page.getByRole("button", { name: /Spoken product introduction/ }).click();
        const line = page.getByLabel("Presenter’s spoken line");
        await line.fill(Array(16).fill("word").join(" "));
        await expect(page.getByRole("button", { name: "Generate 15-second ad" })).toBeDisabled();
        await line.fill(script);
      }
      const quote = page.getByText(/Estimated provider cost/);
      await expect(quote).toContainText(direction === "runway" ? "$1.68" : "$2.52");
      await page.getByRole("checkbox", { name: /I have permission to send/ }).check();
      await page.getByRole("checkbox", { name: /I confirm the premium/ }).check();
      await page.getByRole("checkbox", { name: /Generate one 15-second ad/ }).check();
      await page.getByRole("button", { name: "Generate 15-second ad" }).click();
      await refreshResult(page);
      const film = page.getByLabel("Generated product film", { exact: true });
      await expect.poll(() => film.evaluate(video => video.duration)).toBeCloseTo(15, 0);
      if (direction === "product-intro") {
        await expect(page.getByText(/Play with sound and check the spoken line/)).toBeVisible();
        await expect(page.getByRole("paragraph").filter({ hasText: "Presenter’s line" })).toContainText(script);
      }
      await page.getByRole("button", { name: "Approve for publication" }).click();
      const mp4 = page.getByRole("link", { name: "Download MP4" });
      await expect(mp4).toBeVisible();
      const asset = new URL(await mp4.getAttribute("href"), fixture.origin).pathname.split("/").pop();
      const stored = await fixture.db.query("select metadata from brand_assets where id=$1 and approved", [asset]);
      expect(stored.rows[0].metadata).toMatchObject({
        campaignId: campaign, productId: product.id, sourceId: product.asset_id, filmDirection: direction,
        requestedDurationSeconds: 15, nativeAudioRequested: direction === "product-intro",
        ...(direction === "product-intro" && { script }),
      });
      assets.push(asset);
    }
    expect(new Set(assets).size).toBe(2);
    await page.getByRole("link", { name: "Open campaign package" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download campaign ZIP" }).click();
    const archive = unzipSync(await readFile(await (await download).path()));
    const paths = JSON.parse(strFromU8(archive["asset-files.json"]));
    for (const id of assets) expect(archive[paths[id]]?.length).toBeGreaterThan(0);
    expect(strFromU8(archive["advertising-copy.txt"])).toContain(script);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("a brand model, multi-garment shoot, talking ad and media edits use the same private campaign", async ({ page }) => {
  test.setTimeout(150000);
  const fixture = await startMerchantFixture({ mockProviders: true, fixtureFalBudget: "4" });
  try {
    const workspace = await merchant(page, fixture);
    const api = fixture.origin + "/api/brands";
    const call = async (response, expected = 200) => {
      const result = await response;
      const value = await result.json();
      expect(result.status(), JSON.stringify(value)).toBe(expected);
      return value;
    };
    const { id: primary, asset_id: original } = (await fixture.db.query(
      "select id,asset_id from brand_products where workspace_id=$1", [workspace],
    )).rows[0];
    const upload = (kind, name, mimeType, buffer) => call(page.request.post(api + "/assets?workspace=" + workspace, {
      multipart: { kind, name, permission: "yes", file: { name, mimeType, buffer } },
    }), 201);
    const second = await upload("product", "Navy blazer.webp", "image/webp", await readFile("public/home-studio/ivory-blazer-model.webp"));
    const blazer = randomUUID();
    await call(page.request.post(api + "/workspace", { data: { action: "product", workspace, id: blazer,
      data: { name: "Navy blazer", asset_id: second.id } } }));
    const { id: campaign } = await call(page.request.post(api + "/workspace", {
      data: { action: "campaignFromPhoto", workspace, asset: original },
    }));
    const { quotes } = await call(page.request.get(api + "/generate?workspace=" + workspace));
    async function generate(model, options) {
      const quote = quotes.find(q => q.key === model);
      expect(quote.enabled, quote.reason).toBe(true);
      const payload = { model, ...options, workspaceId: workspace, requestKey: randomUUID(), rightsConfirmed: true,
        confirmCredits: quote.credits, confirmUsd: quote.estimatedUsd, confirmVideo: quote.mode === "video", confirmPremium: quote.premium };
      const { job } = await call(page.request.post(api + "/generate", { data: payload }));
      expect(job.state, JSON.stringify(job)).toBe("processing");
      const { job: done } = await call(page.request.post(api + "/generate", { data: { action: "refresh", workspaceId: workspace, jobId: job.id } }));
      expect(done.state, JSON.stringify(done)).toBe("completed");
      expect(done.modelKey).toBe(model);
      const asset = api + "/assets/" + done.assetId + "?workspace=" + workspace;
      expect((await page.request.get(asset + "&download=1")).status()).toBe(409);
      await call(page.request.patch(asset, { data: { action: "approve" } }));
      return done.assetId;
    }
    const { rows: [otherProduct] } = await fixture.db.query(
      "with other as (insert into brand_workspaces(owner_id,name) select owner_id,'Other workspace' from brand_workspaces where id=$1 returning id) insert into brand_products(workspace_id,name) select id,'Other garment' from other returning id",
      [workspace],
    );
    for (const options of [
      { model: "outfit", outfitProductIds: [otherProduct.id] },
      { model: "talking-ad", sourceAssetId: second.id, script: "A closer look at our blazer." },
    ]) {
      const quote = quotes.find(q => q.key === options.model);
      const requestKey = randomUUID();
      await call(page.request.post(api + "/generate", { data: {
        ...options, productId: primary, campaignId: campaign, workspaceId: workspace, requestKey,
        rightsConfirmed: true, confirmCredits: quote.credits, confirmUsd: quote.estimatedUsd,
        confirmVideo: quote.mode === "video", confirmPremium: quote.premium,
      } }), 400);
      const reserved = await fixture.db.query("select id from brand_jobs where workspace_id=$1 and request_key=$2", [workspace, requestKey]);
      expect(reserved.rows).toHaveLength(0);
    }
    const portrait = await generate("brand-model", { modelTraits: { name: "Mira", age: "26–40", bodyType: "Athletic", appearance: "Brown eyes and warm olive skin", hair: "Short dark curls" } });
    await page.goto(fixture.origin + "/brands/studio/photography?" + new URLSearchParams({ workspace, model: portrait }));
    await expect(page.getByRole("combobox", { name: "Subject", exact: true })).toHaveValue("My reference model");
    const scope = { productId: primary, campaignId: campaign };
    const styled = await generate("outfit", { ...scope, outfitProductIds: [blazer], modelAssetId: portrait });
    const script = "I paired our new velvet dress with this tailored blazer.";
    const talking = await generate("talking-ad", { ...scope, sourceAssetId: styled, script });
    await page.goto(fixture.origin + "/brands/studio/talking-ads?" + new URLSearchParams({ workspace, campaign, source: styled }));
    await expect(page.getByText(script, { exact: true })).toBeVisible();
    const reframed = await generate("reframe", { ...scope, sourceAssetId: styled, ratio: "16:9" });
    const motion = await upload("video", "Walking.mp4", "video/mp4", await readFile("tests/fixtures/brand-sample.mp4"));
    const animated = await generate("motion-transfer", { ...scope, sourceAssetId: styled, motionAssetId: motion.id });
    const upscaled = await generate("video-upscale", { ...scope, sourceAssetId: talking });
    await page.goto(fixture.origin + "/brands/campaigns?" + new URLSearchParams({ workspace, campaign }));
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download campaign ZIP" }).click();
    const archive = unzipSync(await readFile(await (await downloading).path()));
    const paths = JSON.parse(strFromU8(archive["asset-files.json"]));
    for (const id of [styled, talking, reframed, animated, upscaled]) expect(archive[paths[id]]?.length).toBeGreaterThan(0);
    expect(paths[portrait]).toBeUndefined();
    expect(paths[motion.id]).toBeUndefined();
    expect(strFromU8(archive["advertising-copy.txt"])).toContain(script);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("photography and video run through persistent queues, fidelity review, approval and private downloads", async ({
  page,
}) => {
  test.setTimeout(120000);
  const f = await startMerchantFixture({ mockProviders: true });
  try {
    const w = await merchant(page, f);
    const goto = (path) =>
      page.goto(f.origin + "/brands/studio/" + path + "?workspace=" + w);
    await goto("photography");
    await page.getByRole("button", { name: "Fabric detail" }).click();
    await page.getByText("Adjust art direction", {exact:true}).click();
    await expect(page.getByLabel("Photography style")).toHaveValue("Product close-up");
    await expect(page.getByLabel("Composition")).toHaveValue("Detail crop");
    await expect(page.getByLabel("Lighting")).toHaveValue("Window light");
    await page.getByRole("button", { name: /Use Nano Banana Pro/ }).click();
    await expect(page.getByLabel("Generation model")).toHaveValue("editorial");
    await expect(page.getByText(/Estimated provider cost/)).toContainText("$0.15");
    await expect(page.getByLabel(/confirm the premium model/)).not.toBeChecked();
    await page.getByRole("button", { name: "On-model lookbook" }).click();
    await expect(page.getByRole("combobox", { name: "Subject", exact: true })).toHaveValue("Synthetic adult model");
    await page.getByLabel("Generation model").selectOption("standard");
    await expect(
      page.getByText("Workspace balance · 350 generation credits"),
    ).toBeVisible();
    await expect(page.getByText(/Estimated provider cost/)).toContainText(
      "$0.0398",
    );
    await page.getByLabel(/I have permission to send/).check();
    await page.getByRole("button", { name: "Generate photograph" }).click();
    await expect(
      page.getByRole("button", { name: "Check status" }),
    ).toBeVisible();
    await page.reload();
    await refreshResult(page);
    const photo = (
      await f.db.query("select id from brand_assets where kind='image'")
    ).rows[0].id;
    const url =
      f.origin +
      "/api/brands/assets/" +
      photo +
      "?workspace=" +
      w +
      "&download=1";
    expect((await page.request.get(url)).status()).toBe(409);
    await page
      .getByText("Report a garment discrepancy", { exact: true })
      .click();
    await page
      .getByLabel("Which detail changed?")
      .selectOption("Fabric or texture");
    await page
      .getByLabel("Review note (optional)")
      .fill("Compare the velvet finish with the source photograph.");
    await page.getByRole("button", { name: "Save garment report" }).click();
    await expect(page.getByText(/Garment issue awaiting review/)).toBeVisible();
    await captureReview(
      page,
      page.getByText(/Garment issue awaiting review/),
      "garment-review",
    );
    await page.reload();
    await page
      .getByRole("button", { name: "Resolve issue and approve" })
      .click();
    await expect(
      page.getByRole("link", { name: "Download JPEG" }),
    ).toBeVisible();
    const result = await page.request.get(url);
    expect(result.status()).toBe(200);
    expect((await sharp(await result.body()).metadata()).format).toBe("jpeg");
    await goto("video-ads");
    await page.getByRole("button", { name: /Quick motion clip/ }).click();
    await page.getByLabel("Approved starting image").selectOption(photo);
    await expect(page.getByText(/Estimated provider cost/)).toContainText(
      "$0.21",
    );
    await page.getByLabel(/I have permission to send/).check();
    await page
      .getByRole("checkbox", { name: /Generate one five-second video/ })
      .check();
    await page.getByRole("button", { name: "Generate film" }).click();
    await refreshResult(page);
    await page.getByRole("button", { name: "Approve for publication" }).click();
    const link = page.getByRole("link", { name: "Download MP4" });
    await expect(link).toHaveCSS("color", "rgb(255, 255, 255)");
    const download = await page.request.get(
      new URL(await link.getAttribute("href"), f.origin).href,
    );
    expect(download.status()).toBe(200);
    expect(await download.body()).toEqual(
      await readFile("tests/fixtures/brand-sample.mp4"),
    );
    const film = page.locator("video[aria-label='Generated product film']");
    await expect.poll(() => film.evaluate((el) => el.duration)).toBe(5);
    await captureReview(page, link, "video-approval");
    const jobs = (
      await f.db.query(
        "select state,credits,provider_request_id from brand_jobs order by created_at",
      )
    ).rows;
    expect(jobs.map((j) => [j.state, j.credits])).toEqual([
      ["completed", 1],
      ["completed", 5],
    ]);
    expect(new Set(jobs.map((j) => j.provider_request_id)).size).toBe(2);
    expect(
      (await f.db.query("select generation from brand_entitlements")).rows[0]
        .generation,
    ).toBe(344);
    expect(f.errors).toEqual([]);
  } finally {
    if (f.errors.length) console.error(f.errors);
    await f.close();
  }
});
test("a filtered ad library search becomes a saved, analyzed original brief and downloadable campaign", async ({
  page,
}) => {
  test.setTimeout(120000);
  const f = await startMerchantFixture({ mockProviders: true });
  try {
    const w = await merchant(page, f);
    await page.goto(f.origin + "/brands/intelligence/ads?workspace=" + w);
    const keyword = "Velvet dress";
    await page.getByLabel("Keyword or product").fill(keyword);
    await page.locator('select[name="country"]').selectOption("GB");
    const media = page.locator('select[name="media"]');
    if (!(await media.isVisible()))
      await page
        .locator("details")
        .filter({ has: media })
        .locator("summary")
        .click();
    await media.selectOption("IMAGE");
    await page.getByRole("button", { name: /Search ads · 1 credit/ }).click();
    await expect(
      page.getByRole("heading", { name: "Test textile house" }),
    ).toBeVisible();
    await expect(
      page.getByText(`${keyword}. Discover the collection.`, { exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Research details" }).click();
    await page.getByRole("button", { name: "Save reference" }).click();
    await expect(page.getByRole("button", { name: "Unsave" })).toBeVisible();
    await page.getByRole("button", { name: "Analyze", exact: true }).click();
    await expect(page.getByText("Recommended experiments")).toBeVisible();
    await captureReview(
      page,
      page.getByText("Recommended experiments"),
      "ad-analysis",
    );
    await page.getByRole("button", { name: "Create My Campaign" }).click();
    await page.getByLabel("Campaign name").fill("Velvet evening edit");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByLabel("Original creative direction")).toHaveValue(
      /your own garment/,
    );
    await page.getByRole("button", { name: "Continue" }).click();
    await page
      .getByRole("checkbox", { name: /I verified the product/ })
      .check();
    await page
      .getByRole("button", { name: "Create editable campaign" })
      .click();
    await page.getByRole("button", { name: "Approve design" }).click();
    await expect(
      page.getByRole("button", { name: "Approved", exact: true }),
    ).toBeVisible();
    const done = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download PNG" }).click();
    const meta = await sharp(
      await readFile(await (await done).path()),
    ).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["png", 1080, 1350]);
    expect(
      (await f.db.query("select research from brand_entitlements")).rows[0]
        .research,
    ).toBe(499);
    expect(f.errors).toEqual([]);
  } finally {
    if (f.errors.length) console.error(f.errors);
    await f.close();
  }
});

test("rejected and ambiguous provider submissions settle safely and replay uses the same reservation", async ({
  page,
}) => {
  test.setTimeout(120000);
  const f = await startMerchantFixture({ mockProviders: true });
  try {
    const workspace = await merchant(page, f);
    const { id: product } = (
      await f.db.query("select id from brand_products where workspace_id=$1", [
        workspace,
      ])
    ).rows[0];
    const post = (key, overrides = {}) =>
      page.request.post(f.origin + "/api/brands/generate", {
        data: {
          workspaceId: workspace,
          productId: product,
          requestKey: key,
          model: "standard",
          rightsConfirmed: true,
          confirmCredits: 1,
          confirmUsd: 0.0398,
          ...overrides,
        },
      });
    expect((await post(randomUUID(), { confirmCredits: 0 })).status()).toBe(
      400,
    );
    await f.db.query(
      "update brand_products set name='Fixture denied credentials' where id=$1",
      [product],
    );
    const rejected = await post(randomUUID());
    expect(rejected.status()).toBe(200);
    expect((await rejected.json()).job.state).toBe("failed");
    expect(
      (await f.db.query("select generation from brand_entitlements")).rows[0]
        .generation,
    ).toBe(350);
    await f.db.query(
      "update brand_products set name='Fixture lost acknowledgement' where id=$1",
      [product],
    );
    const key = randomUUID(),
      first = await post(key),
      replay = await post(key);
    expect(first.status()).toBe(200);
    expect(replay.status()).toBe(200);
    const held = (await first.json()).job;
    expect(held.state).toBe("requires_reconciliation");
    expect((await replay.json()).job.id).toBe(held.id);
    expect(
      (await f.db.query("select generation from brand_entitlements")).rows[0]
        .generation,
    ).toBe(349);
    await f.db.query("update brand_entitlements set generation=0");
    expect((await post(randomUUID())).status()).toBe(402);
    expect(
      (await f.db.query("select count(*)::int as n from brand_jobs")).rows[0].n,
    ).toBe(2);
    await page.goto(
      f.origin + "/brands/studio/photography?workspace=" + workspace,
    );
    await expect(
      page.getByText("Workspace balance · 0 generation credits"),
    ).toBeVisible();
    await expect(
      page.getByText("This model needs more generation credits than this workspace has."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Generate photograph" }),
    ).toBeDisabled();
  } finally {
    await f.close();
  }
});
