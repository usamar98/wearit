import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { require as loadTypeScript } from "tsx/cjs/api";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";
import { bob } from "../platform-fixture.mjs";

const { defaultBrief } = loadTypeScript("../../src/lib/brands/content.ts", import.meta.url);
const creativeTools = [
  ["AI Photography", "studio/photography"],
  ["AI UGC Studio", "dashboard", "&new=1&format=creator"],
  ["Ad Studio", "studio/image-ads"],
  ["Collection Studio", "studio/outfit-photos"],
];
const sections = [
  ["Overview", "dashboard"],
  ["Product to Ads", "dashboard", "&new=1&format=image"],
  ["AI UGC Studio", "dashboard", "&new=1&format=creator"],
  ["AI Photography", "studio/photography", "", [["Photography", "studio/photography"], ["Brand models", "studio/brand-models"]]],
  ["Ad Studio", "studio/image-ads", "", [["Single image", "studio/image-ads"], ["Carousel", "studio/carousel-ads"], ["Fashion video", "studio/video-ads"]]],
  ["Collection Studio", "studio/outfit-photos"],
  ["AdRadar Intelligence", "intelligence/ads", "", [["AdRadar", "intelligence/ads"], ["Fashion Demand Radar", "intelligence/demand"], ["Competitors", "intelligence/competitors"], ["Saved ads", "intelligence/saved"]]],
  ["My Campaigns", "campaigns", "", [["Campaign Builder", "campaigns"], ["Campaign Planner", "campaigns/planner"]]],
  ["Brand & Assets", "products", "", [["Products", "products"], ["Asset library", "assets"], ["Brand kit", "brand-kit"], ["Media tools", "studio/media-tools"]]],
  ["Settings", "settings"],
];

async function openWorkspaceMenu(page, isMobile) {
  const menu = page.getByRole("button", { name: "Workspace menu" });
  if (isMobile && await menu.getAttribute("aria-expanded") !== "true") await menu.tap();
  return page.getByRole("navigation", { name: "Business workspace" });
}

async function captureLayout(page, info, state) {
  if (process.env.WEARBRIEF_CAPTURE_DASHBOARD !== "1") return;
  await page.evaluate(() => document.fonts.ready);
  const file = info.outputPath(state + ".png");
  await page.screenshot({ path: file, animations: "disabled" });
  await info.attach(state, { path: file, contentType: "image/png" });
}

async function createStudio(page, fixture) {
  const login = await page.request.post(fixture.origin + "/auth/login", {
    form: { email: fixture.email, password: fixture.password, next: "/brands/dashboard" },
    maxRedirects: 0,
  });
  expect(login.status()).toBe(303);
  const created = await page.request.post(fixture.origin + "/api/brands/workspace", {
    data: { action: "create", name: "Atelier Noire" },
  });
  expect(created.ok()).toBe(true);
  return (await created.json()).id;
}

async function addJacket(page, fixture, workspace) {
  const uploaded = await page.request.post(fixture.origin + "/api/brands/assets?workspace=" + workspace, {
    headers: { Origin: fixture.origin },
    multipart: {
      kind: "product", name: "Jacket original", permission: "yes",
      file: { name: "jacket.webp", mimeType: "image/webp", buffer: await readFile("public/home-studio/ivory-blazer-upload.webp") },
    },
  });
  expect(uploaded.status()).toBe(201);
  const { id: asset } = await uploaded.json();
  const { rows: [product] } = await fixture.db.query(
    "insert into brand_products(workspace_id,name,asset_id) values ($1,$2,$3) returning id",
    [workspace, "Tailored wool jacket", asset],
  );
  return { product: product.id, asset };
}

test("the dashboard guides creation and reopens the same campaign across its studio tools", async ({ page, isMobile }, info) => {
  test.setTimeout(120000);
  const fixture = await startMerchantFixture();
  const paidRequests = [];
  page.on("request", request => {
    const host = new URL(request.url()).hostname;
    if (/(^|\.)(fal\.run|api\.fal\.ai|dataforseo\.com|scrapecreators\.com)$/.test(host)) paidRequests.push(host);
  });
  try {
    const workspace = await createStudio(page, fixture);
    const href = path => fixture.origin + "/brands/" + path + "?" + new URLSearchParams({ workspace });
    await page.goto(href("dashboard"));
    const gallery = page.getByRole("region", { name: "Creative studio", exact: true });
    await expect(gallery).toBeVisible();
    const firstTool = gallery.getByRole("link", { name: creativeTools[0][0], exact: true });
    const start = page.getByRole("region", { name: "Start with your product." });
    await expect(start.getByRole("link", { name: "Import product URL" })).toHaveAttribute("href", "/brands/dashboard?workspace=" + workspace + "&new=1&entry=url&format=image");
    await expect(start.getByRole("link", { name: "Upload product" })).toHaveAttribute("href", "/brands/dashboard?workspace=" + workspace + "&new=1&entry=upload&format=image");
    for (const [name, path, extra = ""] of creativeTools) {
      const link = gallery.getByRole("link", { name, exact: true });
      await expect(link).toHaveAttribute("href", new URL(href(path)).pathname + "?workspace=" + workspace + extra);
      await expect(link.locator("img").first()).toBeVisible();
      await expect.poll(() => link.locator("img").evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0))).toBe(true);
    }
    const flow = page.getByRole("region", { name: "Campaign workflow" });
    await expect(flow.getByRole("listitem")).toHaveCount(4);
    await expect(flow.locator('[aria-current="step"]')).toContainText("Upload a product");
    const newCampaign = page.getByRole("link", { name: "Create campaign", exact: true });
    await expect(newCampaign).toHaveCount(1);
    await expect(newCampaign).toHaveAttribute("href", "/brands/dashboard?workspace=" + workspace + "&new=1");
    await expect(page.getByRole("heading", { name: "Recent campaigns", exact: true })).toBeVisible();
    await captureLayout(page, info, "empty-dashboard");
    const originalViewport = page.viewportSize();
    for (const width of isMobile ? [320, originalViewport.width] : [768, 1024, originalViewport.width]) {
      await page.setViewportSize({ width, height: originalViewport.height });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
        { message: "The dashboard must fit at " + width + " CSS pixels" }).toBeLessThanOrEqual(1);
    }
    await newCampaign.click();
    await expect(page).toHaveURL(href("dashboard") + "&new=1");
    await expect(page.getByRole("heading", { name: "Create campaign", exact: true, level: 1 })).toBeVisible();
    await expect(flow).toHaveCount(0);
    await expect(gallery).toHaveCount(0);
    await page.goBack();
    await expect(gallery).toBeVisible();
    if (isMobile) await firstTool.tap();
    else await firstTool.press("Enter");
    await expect(page).toHaveURL(href("studio/photography"));
    await expect(page.getByRole("heading", { name: "Photography", exact: true, level: 1 })).toBeVisible();

    const { product, asset } = await addJacket(page, fixture, workspace);
    const draftName = "Winter tailoring campaign";
    const draft = await fixture.db.query(
      "insert into brand_campaigns(workspace_id, product_id, name, brief) values ($1,$2,$3,$4) returning id",
      [workspace, product, draftName, JSON.stringify(defaultBrief)],
    );
    await page.goto(href("dashboard"));
    const resume = page.getByRole("link", { name: draftName, exact: true });
    await expect(resume).toBeVisible();
    const thumbnail = resume.locator("img");
    await expect(thumbnail).toHaveCount(1);
    await thumbnail.scrollIntoViewIfNeeded();
    await expect.poll(() => thumbnail.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await captureLayout(page, info, "campaign-dashboard");
    const recentShortcut = page.getByRole("link", { name: "Jump to recent campaigns" });
    if (isMobile) await recentShortcut.tap();
    else await recentShortcut.press("Enter");
    await expect(page).toHaveURL(url => url.pathname === "/brands/dashboard" && url.searchParams.get("workspace") === workspace && url.hash === "#campaign-desk");
    await expect(page.getByRole("region", { name: "Recent campaigns" }).getByRole("heading", { name: "Recent campaigns" })).toBeInViewport();
    await captureLayout(page, info, "campaign-desk");
    if (isMobile) await resume.tap();
    else await resume.press("Enter");
    const campaign = draft.rows[0].id;
    await expect(page).toHaveURL(href("dashboard") + "&campaign=" + campaign);
    await expect(flow).toContainText(draftName);
    await expect(flow.locator('[aria-current="step"]')).toContainText("Approve one photo");
    await flow.getByRole("button", { name: "Approve this photo" }).click();
    await expect(flow.locator('[aria-current="step"]')).toContainText("Create your ads");
    for (const [label, path] of [["Image ad", "image-ads"], ["Carousel", "carousel-ads"], ["Video", "video-ads"]]) {
      await expect(flow.getByRole("link", { name: label, exact: true })).toHaveAttribute("href",
        "/brands/studio/" + path + "?" + new URLSearchParams({ workspace, campaign, source: asset }));
    }
    await flow.getByRole("link", { name: "Image ad", exact: true }).click();
    const approvedParams = new URLSearchParams({ workspace, campaign, source: asset });
    const carousel = page.getByRole("navigation", { name: "Ad Studio tools", exact: true }).getByRole("link", { name: "Carousel", exact: true });
    await expect(carousel).toHaveAttribute("href", "/brands/studio/carousel-ads?" + approvedParams);
    await carousel.click();
    await expect(page).toHaveURL(fixture.origin + "/brands/studio/carousel-ads?" + approvedParams);
    const editorNav = await openWorkspaceMenu(page, isMobile);
    await expect(editorNav.getByRole("link", { name: "Ad Studio" })).toHaveAttribute("aria-current", "location");
    await expect(page.getByRole("navigation", { name: "Ad Studio tools" }).getByRole("link", { name: "Fashion video" })).toHaveAttribute("href", "/brands/studio/video-ads?" + approvedParams);
    await editorNav.getByRole("link", { name: "My Campaigns", exact: true }).click();
    await expect(page.getByRole("region", { name: "Campaign Builder" }).getByRole("heading", { name: draftName })).toBeVisible();
    expect((await fixture.db.query("select count(*)::int as count from brand_jobs")).rows[0].count).toBe(0);
    expect(paidRequests).toEqual([]);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("the campaign desk saves an editor's brief and opens the video studio without starting a generation", async ({ page, isMobile }, info) => {
  const fixture = await startMerchantFixture();
  const generationPosts = [];
  page.on("request", request => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api/brands/generate") generationPosts.push(request.url());
  });
  try {
    const workspace = await createStudio(page, fixture);
    const { product, asset } = await addJacket(page, fixture, workspace);
    await fixture.db.query("update brand_members set role='editor' where workspace_id=$1", [workspace]);
    await page.goto(fixture.origin + "/brands/dashboard?" + new URLSearchParams({ workspace, new: "1" }));
    const desk = page.getByRole("region", { name: "Campaign desk" });
    await expect(page.getByRole("heading", { name: "Create campaign", exact: true, level: 1 })).toBeVisible();
    await expect(desk.getByRole("heading", { name: "Creator try-on" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Recent campaigns" })).toHaveCount(0);
    await captureLayout(page, info, "create-campaign-desk");
    const change = desk.getByRole("button", { name: "Change campaign format" });
    if (isMobile) await change.tap();
    else await change.press("Enter");
    const picker = page.getByRole("dialog");
    await expect(picker).toHaveAccessibleName("Choose a campaign format");
    await expect(picker.getByRole("button", { name: /Creator try-on/ })).toHaveAttribute("aria-pressed", "true");
    await expect(picker.getByRole("button", { name: /Talking creator/ })).toBeVisible();
    await expect(picker.getByText("Unboxing", { exact: true })).toBeVisible();
    await expect(picker.getByRole("button", { name: /Unboxing/ })).toBeDisabled();
    await captureLayout(page, info, "campaign-format-picker");
    if (isMobile) {
      const box = await picker.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
      await picker.getByRole("button", { name: "Close picker" }).tap();
    } else {
      await page.keyboard.press("Escape");
      await expect(change).toBeFocused();
    }
    await expect(picker).toBeHidden();

    await desk.getByRole("button", { name: "Choose a product" }).click();
    await picker.getByRole("button", { name: "Tailored wool jacket" }).click();
    await desk.getByRole("button", { name: "Choose an opening hook" }).click();
    await picker.getByRole("button", { name: /Fabric first/ }).click();
    await desk.getByRole("button", { name: "Choose a location" }).click();
    await captureLayout(page, info, "location-picker");
    await picker.getByRole("button", { name: /City street/ }).click();
    const selectedProduct = desk.getByRole("button", { name: "Choose a product, Tailored wool jacket" });
    await expect.poll(() => selectedProduct.evaluate(tile =>
      tile.querySelector("img").getBoundingClientRect().bottom <= tile.querySelector("strong").getBoundingClientRect().top,
    ), { message: "Selected photographs must leave the tile's caption readable" }).toBe(true);
    const prompt = "Finish on the stitched lapel as the model turns.";
    await desk.getByText("Creative brief and settings", { exact: true }).click();
    await desk.getByLabel(/Creative prompt/).fill(prompt);
    await desk.getByRole("combobox", { name: "Motion", exact: true }).selectOption("Slow studio turn");
    await desk.getByRole("textbox", { name: "Call to action", exact: true }).fill("See the winter jacket");
    await desk.getByLabel("Aspect ratio").selectOption("16:9");
    await desk.getByLabel("Duration").selectOption("12");
    const preview = desk.getByRole("complementary", { name: "Campaign preview" });
    await expect(preview).toContainText("12s MP4");
    await expect(preview).toContainText("See the winter jacket");
    await expect(preview).toContainText("generation credits");
    await captureLayout(page, info, "campaign-brief");
    if (isMobile) {
      await page.setViewportSize({ width: 320, height: 720 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
        .toBeLessThanOrEqual(1);
    }
    await desk.getByRole("button", { name: "Create campaign", exact: true }).click();
    await expect(page).toHaveURL(url => url.pathname === "/brands/studio/video-ads" &&
      url.searchParams.get("workspace") === workspace && url.searchParams.get("source") === asset && Boolean(url.searchParams.get("campaign")));
    const campaign = new URL(page.url()).searchParams.get("campaign");
    const { rows: [saved] } = await fixture.db.query("select product_id,brief from brand_campaigns where id=$1 and workspace_id=$2", [campaign, workspace]);
    expect(saved.product_id).toBe(product);
    expect(saved.brief).toMatchObject({
      format: "Landscape banner", outputs: ["Video"], cta: "See the winter jacket",
      desk: { format: "creator", motion: "Slow studio turn", hook: expect.stringContaining("fabric"), location: expect.stringContaining("city sidewalk"), prompt, ratio: "16:9", duration: 12 },
    });
    await expect(page.getByLabel("Approved starting image")).toHaveValue(asset);
    await expect.poll(() => page.getByLabel("Ad prompt", { exact: true }).inputValue()).toContain(prompt);
    await expect(page.getByLabel("Ad duration")).toHaveValue("12");
    expect(generationPosts).toEqual([]);
    expect((await fixture.db.query("select count(*)::int as n from brand_jobs")).rows[0].n).toBe(0);
    expect((await fixture.db.query("select count(*)::int as n from brand_credit_ledger")).rows[0].n).toBe(0);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("the talking-creator campaign quotes native speech and can reuse a merchant's on-model photo", async ({ page }) => {
  const fixture = await startMerchantFixture();
  try {
    const workspace = await createStudio(page, fixture);
    const { asset } = await addJacket(page, fixture, workspace);
    await page.goto(fixture.origin + "/brands/dashboard?" + new URLSearchParams({ workspace, new: "1", format: "talking-creator" }));
    const desk = page.getByRole("region", { name: "Campaign desk" });
    const preview = desk.getByRole("complementary", { name: "Campaign preview" });
    await expect(desk.getByRole("heading", { name: "Talking creator" })).toBeVisible();
    await expect(preview).toContainText("15s MP4 with speech");
    await expect(preview).toContainText("product photograph + spoken film");
    await desk.getByRole("button", { name: /Choose a model/ }).click();
    await page.getByRole("button", { name: /Use the source photo/ }).click();
    await expect(preview).toContainText("Source photo framing");
    await expect(preview).not.toContainText("product photograph +");
    await desk.getByRole("button", { name: "Choose a product" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Tailored wool jacket" }).click();
    await desk.getByRole("button", { name: "Create campaign", exact: true }).click();
    await expect(page).toHaveURL(url => url.pathname === "/brands/studio/video-ads" && url.searchParams.get("source") === asset);
    await expect(page.getByText("Start with a visible face", { exact: true })).toBeVisible();
    expect((await fixture.db.query("select count(*)::int as n from brand_jobs")).rows[0].n).toBe(0);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("a first-time merchant uploads a product in the campaign desk and opens the selected image editor", async ({ page }) => {
  const fixture = await startMerchantFixture();
  try {
    const workspace = await createStudio(page, fixture);
    await page.goto(fixture.origin + "/brands/dashboard?" + new URLSearchParams({ workspace, new: "1" }));
    const desk = page.getByRole("region", { name: "Campaign desk" });
    const create = desk.getByRole("button", { name: "Create campaign", exact: true });
    await desk.getByRole("button", { name: "Change campaign format" }).click();
    const picker = page.getByRole("dialog");
    await picker.getByRole("button", { name: /^Image ad/ }).click();
    await expect(desk.getByLabel("Duration")).toHaveCount(0);
    await create.click();
    await expect(picker).toHaveAccessibleName("Choose a product");
    const upload = page.waitForEvent("filechooser");
    await picker.getByRole("button", { name: /Upload a product/ }).click();
    await (await upload).setFiles("public/home-studio/ivory-blazer-upload.webp");
    await picker.getByRole("textbox", { name: "Product name", exact: true }).fill("New capsule jacket");
    await expect(picker.getByRole("button", { name: "Use this photo" })).toBeDisabled();
    await picker.getByRole("checkbox", { name: /commercial rights/ }).check();
    await picker.getByRole("button", { name: "Use this photo" }).click();
    await expect(picker).toBeHidden();
    await expect(desk.getByRole("button", { name: /Choose a product, New capsule jacket/ })).toBeVisible();
    await create.click();
    await expect(page).toHaveURL(url => url.pathname === "/brands/studio/image-ads" && url.searchParams.get("workspace") === workspace);
    const { rows: [campaign] } = await fixture.db.query(
      "select c.id,c.brief,p.asset_id from brand_campaigns c join brand_products p on p.id=c.product_id where c.workspace_id=$1 and p.name=$2",
      [workspace, "New capsule jacket"],
    );
    expect(campaign.brief.outputs).toEqual(["Static ad"]);
    expect(new URL(page.url()).searchParams.get("campaign")).toBe(campaign.id);
    expect(new URL(page.url()).searchParams.get("source")).toBe(campaign.asset_id);
    await expect(page.getByRole("button", { name: "Save draft", exact: true })).toBeVisible();
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("a video brief with an approved model opens photography, retries once, and rejects a model outside the workspace", async ({ page }) => {
  const fixture = await startMerchantFixture();
  try {
    const workspace = await createStudio(page, fixture);
    const { product } = await addJacket(page, fixture, workspace);
    const { rows: [other] } = await fixture.db.query(
      "insert into brand_workspaces(owner_id,name) values ($1,'Other studio') returning id", [bob],
    );
    const { rows: [otherModel] } = await fixture.db.query(
      "insert into brand_assets(workspace_id,kind,name,storage_path,mime,approved) values ($1,'model','Other model',$2,'image/webp',true) returning id",
      [other.id, other.id + "/model.webp"],
    );
    await page.goto(fixture.origin + "/brands/dashboard?" + new URLSearchParams({ workspace, new: "1" }));
    const desk = page.getByRole("region", { name: "Campaign desk" });
    const picker = page.getByRole("dialog");
    await desk.getByRole("button", { name: "Choose a product" }).click();
    await picker.getByRole("button", { name: "Tailored wool jacket" }).click();
    await desk.getByRole("button", { name: "Choose a model" }).click();
    await expect(picker.getByRole("button", { name: "Other model" })).toHaveCount(0);
    await picker.getByLabel("Model photograph").setInputFiles("public/home-studio/ivory-blazer-model.webp");
    await picker.getByLabel("Model name").fill("Campaign model");
    await picker.getByRole("checkbox", { name: /commercial rights/ }).check();
    await picker.getByRole("button", { name: "Use this photo" }).click();
    await expect(desk.getByRole("button", { name: /Choose a model, Campaign model/ })).toBeVisible();
    await desk.getByRole("button", { name: "Change campaign format" }).click();
    await picker.getByRole("button", { name: /Runway walk/ }).click();
    const api = fixture.origin + "/api/brands/workspace";
    const save = page.waitForRequest(request => request.method() === "POST" && request.url() === api);
    await desk.getByRole("button", { name: "Create campaign", exact: true }).click();
    const payload = (await save).postDataJSON();
    await expect(page).toHaveURL(url => url.pathname === "/brands/studio/photography" &&
      url.searchParams.get("workspace") === workspace && url.searchParams.get("campaign") === payload.campaign);
    const { rows: [model] } = await fixture.db.query(
      "select id from brand_assets where workspace_id=$1 and kind='model' and name='Campaign model' and approved", [workspace],
    );
    const photography = page.getByRole("group").filter({ has: page.getByRole("heading", { name: "New product photograph", exact: true }) });
    await expect(photography.getByRole("combobox", { name: "Authorized model reference", exact: true })).toHaveValue(model.id);
    await expect(photography.getByRole("combobox", { name: "Product", exact: true })).toHaveValue(product);
    const { rows: [saved] } = await fixture.db.query("select product_id,brief from brand_campaigns where id=$1", [payload.campaign]);
    expect(saved.product_id).toBe(product);
    expect(saved.brief).toMatchObject({ outputs: ["Video"], desk: { format: "runway", modelId: model.id } });

    const headers = { Origin: fixture.origin };
    const replay = await page.request.post(api, { data: payload, headers });
    expect(replay.ok()).toBe(true);
    expect((await replay.json()).id).toBe(payload.campaign);
    const rejected = await page.request.post(api, {
      data: { ...payload, campaign: randomUUID(), brief: { ...payload.brief, desk: { ...payload.brief.desk, modelId: otherModel.id } } },
      headers,
    });
    expect(rejected.status()).toBe(400);
    expect((await rejected.json()).error).toMatch(/approved model.*workspace/i);
    expect((await fixture.db.query("select id from brand_campaigns where workspace_id=$1", [workspace])).rows).toEqual([{ id: payload.campaign }]);
    expect((await fixture.db.query("select id from brand_products where workspace_id=$1", [workspace])).rows).toEqual([{ id: product }]);
    expect((await fixture.db.query("select count(*)::int as n from brand_jobs")).rows[0].n).toBe(0);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("search finds nested actions by keyboard and returns focus when dismissed", async ({ page, isMobile }) => {
  const fixture = await startMerchantFixture();
  try {
    const workspace = await createStudio(page, fixture);
    const dashboard = fixture.origin + "/brands/dashboard?workspace=" + workspace;
    await page.goto(dashboard);
    const trigger = page.getByRole("button", { name: "Search workspace tools" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Find a workspace tool" });
    const search = dialog.getByRole("searchbox", { name: "Find a workspace tool" });
    await expect(search).toBeFocused();
    await search.fill("no-such-tool");
    await expect(dialog.getByRole("status")).toHaveText("No matching tools.");
    await search.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Control+k");
    await expect(search).toBeFocused();
    await expect(search).toHaveValue("");
    await search.fill("remove background");
    const remove = dialog.getByRole("link", { name: "Remove background", exact: true });
    await expect(remove).toHaveAttribute("href", "/brands/studio/media-tools?workspace=" + workspace + "&tool=background-remove");
    await search.press("ArrowDown");
    await expect(remove).toBeFocused();
    await remove.press("Enter");
    await expect(page).toHaveURL(url => url.pathname === "/brands/studio/media-tools" && url.searchParams.get("workspace") === workspace && url.searchParams.get("tool") === "background-remove");
    await expect(dialog).toBeHidden();
    const nav = await openWorkspaceMenu(page, isMobile);
    await expect(nav.getByRole("link", { name: "Brand & Assets", exact: true })).toHaveAttribute("aria-current", "location");
    expect((await fixture.db.query("select count(*)::int as count from brand_jobs")).rows[0].count).toBe(0);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("ten studio sections expose the campaign desk, creation tools and billing", async ({ page, isMobile }) => {
  test.setTimeout(120000);
  const fixture = await startMerchantFixture();
  try {
    const workspace = await createStudio(page, fixture);
    const pathFor = route => "/brands/" + route + "?workspace=" + workspace;
    await page.goto(fixture.origin + pathFor("dashboard"));
    for (const [section, route, extra = "", tools] of sections) {
      const nav = await openWorkspaceMenu(page, isMobile);
      await expect(nav.getByRole("link")).toHaveText(sections.map(([label]) => label));
      const primaryLink = nav.getByRole("link", { name: section, exact: true });
      const destination = pathFor(route) + extra;
      await expect(primaryLink).toHaveAttribute("href", destination);
      await primaryLink.click();
      await expect(page).toHaveURL(fixture.origin + destination);
      if (!tools) continue;
      const sectionNav = page.getByRole("navigation", { name: section + " tools", exact: true });
      for (const [label, route] of tools) {
        await expect(sectionNav.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", pathFor(route));
      }
      await expect(sectionNav.getByRole("link", { name: tools[0][0], exact: true })).toHaveAttribute("aria-current", "page");
    }
    await openWorkspaceMenu(page, isMobile);
    const rail = page.getByRole("complementary", { name: "Studio tools" });
    await expect(rail.getByRole("link", { name: "Personal account", exact: true })).toHaveAttribute("href", "/account");
    await rail.getByRole("link", { name: "Settings", exact: true }).click();
    const billing = page.getByRole("link", { name: "Billing", exact: true });
    await expect(billing).toHaveAttribute("href", pathFor("billing"));
    await billing.click();
    await expect(page).toHaveURL(fixture.origin + pathFor("billing"));
    await openWorkspaceMenu(page, isMobile);
    await expect(rail.getByRole("link", { name: "Settings", exact: true })).toHaveAttribute("aria-current", "location");
    await fixture.db.query("update brand_members set role='viewer' where workspace_id=$1", [workspace]);
    await page.goto(fixture.origin + pathFor("dashboard") + "&new=1");
    await expect(page.getByRole("heading", { name: "Overview", exact: true, level: 1 })).toBeVisible();
    await expect(page.getByRole("region", { name: "Campaign desk" })).toHaveCount(0);
    await expect(rail.getByRole("link", { name: "Create campaign" })).toHaveCount(0);
    await expect((await openWorkspaceMenu(page, isMobile)).getByRole("link")).toHaveCount(10);
    await rail.getByRole("link", { name: "My Campaigns", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Saved campaigns", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Create campaign draft", exact: true })).toHaveCount(0);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("visual creation cards reuse approved output from this workspace beyond the six most recent files", async ({ page }) => {
  const fixture = await startMerchantFixture();
  try {
    const workspace = await createStudio(page, fixture);
    const { rows: [other] } = await fixture.db.query("insert into brand_workspaces(owner_id,name) values ($1,'Other studio') returning id", [bob]);
    const output = async (id, kind, name, approved, metadata, createdAt) => {
      const asset = randomUUID();
      await fixture.db.query(
        "insert into brand_assets(id,workspace_id,kind,name,storage_path,mime,approved,metadata,created_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        [asset, id, kind, name, id + "/" + asset, kind === "video" ? "video/mp4" : "image/webp", approved, JSON.stringify(metadata), createdAt],
      );
      return asset;
    };
    const metadata = { provider: "fal", jobId: randomUUID(), model: "video-minimax", campaignFormat: "creator" };
    const video = await output(workspace, "video", "Creator output", true, metadata, "2025-01-01");
    const ownPhoto = await output(workspace, "image", "Approved photography", true, { ...metadata, model: "standard" }, "2025-01-01");
    const otherVideo = await output(other.id, "video", "Other creator output", true, metadata, "2025-02-01");
    const unapproved = await output(workspace, "video", "Private draft output", false, metadata, "2025-02-01");
    for (let i = 0; i < 7; i++) await output(workspace, "logo", "Recent logo " + i, true, {}, "2025-03-01");
    const response = await page.request.get(fixture.origin + "/brands/dashboard?workspace=" + workspace);
    expect(response.ok()).toBe(true);
    const document = await response.text();
    for (const asset of [video, ownPhoto]) expect(document).toContain("/api/brands/assets/" + asset);
    for (const asset of [otherVideo, unapproved]) expect(document).not.toContain("/api/brands/assets/" + asset);
    expect((await fixture.db.query("select count(*)::int as n from brand_jobs")).rows[0].n).toBe(0);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("a campaign for an imported product can attach its first photograph and resume", async ({ page }) => {
  const fixture = await startMerchantFixture();
  try {
    const workspace = await createStudio(page, fixture);
    const { rows: [product] } = await fixture.db.query(
      "insert into brand_products(workspace_id,name) values ($1,$2) returning id", [workspace, "Imported trench coat"]);
    const { rows: [campaign] } = await fixture.db.query(
      "insert into brand_campaigns(workspace_id, product_id, name, brief) values ($1,$2,$3,$4) returning id",
      [workspace, product.id, "Trench launch", JSON.stringify(defaultBrief)]);
    const dashboard = fixture.origin + "/brands/dashboard?" + new URLSearchParams({ workspace, campaign: campaign.id });
    await page.goto(dashboard);
    const flow = page.getByRole("region", { name: "Campaign workflow" });
    await expect(flow.locator('[aria-current="step"]')).toContainText("Upload a product");
    await flow.getByRole("link", { name: "Add product photo" }).click();
    await expect(page.getByRole("textbox", { name: "Product name", exact: true })).toHaveValue("Imported trench coat");
    await page.getByLabel("Upload an original photograph").setInputFiles("public/home-studio/ivory-blazer-upload.webp");
    await page.getByLabel("I have commercial rights to use the uploaded photograph.").check();
    await page.getByRole("button", { name: "Save product", exact: true }).click();
    await expect(page).toHaveURL(dashboard);
    await expect(flow.locator('[aria-current="step"]')).toContainText("Approve one photo");
    await expect(flow.getByRole("button", { name: "Approve this photo" })).toBeEnabled();
    expect((await fixture.db.query("select count(*)::int as n from brand_products")).rows[0].n).toBe(1);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});
