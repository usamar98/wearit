import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { require as loadTypeScript } from "tsx/cjs/api";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

const { defaultBrief } = loadTypeScript("../../src/lib/brands/content.ts", import.meta.url);
const creativeTools = [
  ["Create product photography", "studio/photography"],
  ["Create an image ad", "studio/image-ads"],
  ["Create a carousel", "studio/carousel-ads"],
  ["Create a video ad", "studio/video-ads"],
];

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
    for (const [name, path] of creativeTools) {
      const link = gallery.getByRole("link", { name, exact: true });
      await expect(link).toHaveAttribute("href", new URL(href(path)).pathname + "?workspace=" + workspace);
      await expect(link.locator("img").first()).toBeVisible();
      await expect.poll(() => link.locator("img").evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0))).toBe(true);
    }
    const flow = page.getByRole("region", { name: "Campaign workflow" });
    await expect(flow.getByRole("listitem")).toHaveCount(4);
    await expect(flow.locator('[aria-current="step"]')).toContainText("Upload a product");
    const newCampaign = page.locator("main").getByRole("link", { name: "Create campaign", exact: true });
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
    await expect(page.getByRole("heading", { name: "Upload your product", exact: true })).toBeVisible();
    await page.goBack();
    await expect(gallery).toBeVisible();
    if (isMobile) await firstTool.tap();
    else await firstTool.press("Enter");
    await expect(page).toHaveURL(href("studio/photography"));
    await expect(page.getByRole("heading", { name: "Photography", exact: true, level: 1 })).toBeVisible();

    const uploaded = await page.request.post(fixture.origin + "/api/brands/assets?workspace=" + workspace, {
      headers: { Origin: fixture.origin },
      multipart: {
        kind: "product", name: "Jacket original", permission: "yes",
        file: { name: "jacket.webp", mimeType: "image/webp", buffer: await readFile("public/home-studio/ivory-blazer-upload.webp") },
      },
    });
    expect(uploaded.status()).toBe(201);
    const { id: asset } = await uploaded.json();
    const product = await fixture.db.query(
      "insert into brand_products(workspace_id,name,asset_id) values ($1,$2,$3) returning id",
      [workspace, "Tailored wool jacket", asset],
    );
    const draftName = "Winter tailoring campaign";
    const draft = await fixture.db.query(
      "insert into brand_campaigns(workspace_id, product_id, name, brief) values ($1,$2,$3,$4) returning id",
      [workspace, product.rows[0].id, draftName, JSON.stringify(defaultBrief)],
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
    await flow.getByRole("link", { name: "Open campaign", exact: true }).click();
    await expect(page.getByRole("region", { name: "Campaign Builder" }).getByRole("heading", { name: draftName })).toBeVisible();
    await page.goto(href("dashboard") + "&new=1");
    await page.getByRole("textbox", { name: "Product name", exact: true }).fill("New capsule jacket");
    await page.getByLabel(/^Product photograph/).setInputFiles("public/home-studio/ivory-blazer-upload.webp");
    await page.getByRole("checkbox", { name: /I verified the product name/ }).check();
    await page.getByRole("button", { name: "Save product and continue" }).click();
    await expect(page).toHaveURL(url => url.pathname === "/brands/dashboard" && url.searchParams.has("campaign") && url.searchParams.get("campaign") !== campaign);
    await expect(flow).toContainText("New capsule jacket campaign");
    await expect(flow.locator('[aria-current="step"]')).toContainText("Approve one photo");
    expect((await fixture.db.query("select count(*)::int as count from brand_jobs")).rows[0].count).toBe(0);
    expect(paidRequests).toEqual([]);
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});

test("tool search finds actions inside a folded workspace sidebar", async ({ page, isMobile }) => {
  const fixture = await startMerchantFixture();
  try {
    const workspace = await createStudio(page, fixture);
    const dashboard = fixture.origin + "/brands/dashboard?workspace=" + workspace;
    await page.goto(dashboard);
    if (isMobile) await page.getByRole("button", { name: "Workspace menu" }).tap();
    const nav = page.getByRole("navigation", { name: "Business workspace" });
    const group = nav.getByRole("button", { name: "Creative studio", exact: true });
    await group.click();
    await expect(group).toHaveAttribute("aria-expanded", "false");
    await expect(nav.getByRole("link", { name: "Photography", exact: true })).toBeHidden();
    if (isMobile) await page.getByRole("button", { name: "Workspace menu" }).tap();
    await page.keyboard.press("Control+k");
    const search = nav.getByRole("searchbox", { name: "Find a workspace tool" });
    await expect(search).toBeFocused();
    await search.fill("remove background");
    const remove = nav.getByRole("link", { name: "Remove background", exact: true });
    await expect(remove).toHaveAttribute("href", "/brands/studio/media-tools?workspace=" + workspace + "&tool=background-remove");
    await search.press("ArrowDown");
    await expect(remove).toBeFocused();
    await remove.press("Enter");
    await expect(page).toHaveURL(url => url.pathname === "/brands/studio/media-tools" && url.searchParams.get("workspace") === workspace && url.searchParams.get("tool") === "background-remove");
    await page.goto(dashboard);
    if (isMobile) await page.getByRole("button", { name: "Workspace menu" }).tap();
    await expect(group).toHaveAttribute("aria-expanded", "false");
    await group.click();
    await expect(nav.getByRole("link", { name: "Photography", exact: true })).toBeVisible();
    expect((await fixture.db.query("select count(*)::int as count from brand_jobs")).rows[0].count).toBe(0);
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
