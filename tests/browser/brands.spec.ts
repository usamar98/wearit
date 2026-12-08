import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { brandPublicPages } from "../../src/lib/brands/marketing";

test("every public brand resource renders its own title and public page metadata", async ({
  request,
  page,
}) => {
  for (const resource of brandPublicPages) {
    const response = await request.get(resource.path);
    expect(response.status(), resource.path).toBe(200);
    const html = await response.text();
    expect(html, resource.path).toContain("wearit-public-page");
    expect(html, resource.path).toContain(resource.title);
  }
  await page.goto("/brands");
  await expect(
    page
      .getByRole("link", { name: "Explore Fashion Ads", exact: true })
      .first(),
  ).toHaveAttribute("href", "/adradar");
  await page.goto("/brands/tools/ad-aspect-ratio-guide");
  await page.getByLabel("Layout").selectOption("Vertical");
  await expect(page.locator("output")).toContainText("1080 × 1920");
  await page.getByRole("button", { name: "Use the sample blazer" }).click();
  await expect(page.getByLabel("Resized ad preview")).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download resized ad" }).click();
  const resized = await downloadPromise;
  const downloaded = await resized.path();
  expect(downloaded).toBeTruthy();
  const metadata = await sharp(downloaded!).metadata();
  expect([metadata.format, metadata.width, metadata.height]).toEqual(["png", 1080, 1920]);
  const upload = await sharp({ create: { width: 200, height: 100, channels: 3, background: "#423f38" } }).png().toBuffer();
  await page.getByLabel("Product or ad image").setInputFiles({ name: "garment.png", mimeType: "image/png", buffer: upload });
  await page.getByLabel("Layout").selectOption("Square");
  await page.getByLabel("Framing").selectOption("contain");
  await page.getByLabel("File format").selectOption("image/jpeg");
  const jpegDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download resized ad" }).click();
  const jpegPath = await (await jpegDownload).path();
  const jpeg = sharp(jpegPath!);
  expect(await jpeg.metadata()).toMatchObject({ width: 1080, height: 1080, format: "jpeg" });
  const corner = await jpeg.extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer();
  expect([...corner].every(channel => channel > 250)).toBe(true);
  await page.goto("/brands/tools/fashion-campaign-checklist");
  await page.getByRole("checkbox").first().check();
  await expect(page.locator("output")).toContainText("1 of 6");
  await page.goto("/brands/tools/photography-cost-calculator");
  await page.getByRole("button", { name: "Calculate" }).click();
  await expect(page.locator("output")).toContainText(
    "$45.00 per approved image",
  );
  await page.goto("/brands/tools/campaign-budget-calculator");
  await page.getByRole("button", { name: "Calculate" }).click();
  await expect(page.locator("output")).toContainText("$200.00 per variation");
  await page.goto("/brands/tools/fashion-advertising-brief");
  await page.locator('input[name="product"]').fill("Linen shirt");
  await page.locator('input[name="audience"]').fill("Summer shoppers");
  await page.locator('input[name="proof"]').fill("Linen weave");
  await page.locator('input[name="action"]').fill("View the collection");
  await page.getByRole("button", { name: "Create brief" }).click();
  await expect(page.locator("output")).toContainText("Linen shirt");
  await page.goto("/brands/pricing");
  await expect(
    page.getByRole("heading", { name: "Lifetime access" }),
  ).toBeVisible();
});

test("retired sample links take visitors to a fresh campaign", async ({ request }) => {
  for (const path of ["/brands/demo", "/brands/demo?example=winter"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    const destination = new URL(response.headers().location, response.url());
    expect(destination.pathname + destination.search).toBe("/brands/dashboard?new=1");
  }
});

test("signed-out business routes keep private data and paid actions inaccessible", async ({
  request,
}) => {
  const id = randomUUID(),
    get = [
      "dashboard",
      "intelligence/ads",
      "intelligence/saved",
      "intelligence/competitors",
      "products",
      "brand-kit",
      "campaigns",
      "studio/photography",
      "studio/video-ads",
      "assets",
      "billing",
      "settings",
    ];
  for (const slug of get) {
    const r = await request.get("/brands/" + slug, { maxRedirects: 0 });
    if (r.status() === 307) expect(r.headers().location).toContain("/login");
    else {
      expect(r.status()).toBe(200);
      const html = await r.text();
      expect(html).toMatch(/awaiting configuration|NEXT_REDIRECT/);
      expect(html).toMatch(/noindex/);
    }
  }
  for (const route of [
    "/api/brands/radar?workspace=" + id,
    "/api/brands/generate?workspace=" + id,
    "/api/brands/assets/" + id + "?workspace=" + id,
  ]) {
    const r = await request.get(route, { maxRedirects: 0 });
    expect([401, 503]).toContain(r.status());
    expect(r.headers()["cache-control"]).toContain("no-store");
  }
  const checks: [string, unknown][] = [
    [
      "/api/brands/copy",
      { workspace: id, campaign: id, key: id, confirm: true },
    ],
    [
      "/api/brands/radar?workspace=" + id,
      {
        action: "research",
        key: id,
        input: { mode: "search", query: "fixture" },
      },
    ],
    ["/api/brands/generate", { action: "refresh", workspaceId: id, jobId: id }],
    ["/api/brands/workspace", { action: "create", name: "QA fixture" }],
    ["/api/brands/assets?workspace=" + id, {}],
    [
      "/api/brands/billing/checkout",
      { workspaceId: id, plan: "starter", key: id },
    ],
    ["/api/brands/billing/portal", { workspaceId: id, purchaseId: id }],
  ];
  for (const [route, data] of checks) {
    const r = await request.post(route, {
      data,
      headers: { accept: "application/json" },
      maxRedirects: 0,
    });
    expect([401, 503], route).toContain(r.status());
    expect((await r.json()).error).toBeTruthy();
  }
});
