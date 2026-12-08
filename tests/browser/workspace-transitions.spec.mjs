import { expect, test } from "@playwright/test";
import { require as loadTypeScript } from "tsx/cjs/api";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

const { defaultBrief } = loadTypeScript("../../src/lib/brands/content.ts", import.meta.url);

async function openImageEditor(page, fixture) {
  const session = await page.request.post(fixture.origin + "/auth/login", {
    form: { email: fixture.email, password: fixture.password, next: "/brands/dashboard" },
    maxRedirects: 0,
  });
  expect(session.status()).toBe(303);
  const created = await page.request.post(fixture.origin + "/api/brands/workspace", {
    data: { action: "create", name: "Studio navigation" },
  });
  expect(created.ok()).toBe(true);
  const { id: workspace } = await created.json();
  const product = await fixture.db.query(
    "insert into brand_products(workspace_id, name) values ($1, 'Ribbed wool') returning id", [workspace],
  );
  const campaign = await fixture.db.query(
    "insert into brand_campaigns(workspace_id, product_id, name, brief) values ($1, $2, 'Ribbed wool campaign', $3) returning id",
    [workspace, product.rows[0].id, JSON.stringify(defaultBrief)],
  );
  const url = fixture.origin + "/brands/studio/image-ads?workspace=" + workspace;
  await page.goto(url);
  // A successful local editor action also makes sure the page is hydrated before the timed navigation.
  const zones = page.getByRole("button", { name: "Safe zones" });
  await zones.click();
  await expect(zones).toHaveAttribute("aria-pressed", "true");
  return { workspace, campaign: campaign.rows[0].id, url };
}

// Hold the route before the server responds. Prefetch and click requests use the same gate.
// Observing the destination while the gate is closed proves that feedback is client-side.
async function holdRoute(page, path) {
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  let reads = 0;
  await page.route(url => url.pathname === path, async route => {
    if (route.request().headers().rsc === "1") {
      reads++;
      await wait;
    }
    await route.continue();
  });
  return { release, reads: () => reads };
}

async function openTools(page, mobile) {
  const menu = page.getByRole("button", { name: "Workspace menu" });
  if (mobile && await menu.getAttribute("aria-expanded") !== "true") await menu.tap();
  return page.getByRole("navigation", { name: "Business workspace" });
}

test("the editor's campaign button shows the destination while its route is in flight", async ({ page, isMobile }) => {
  const fixture = await startMerchantFixture();
  const gate = await holdRoute(page, "/brands/studio/photography");
  try {
    const { workspace, campaign, url } = await openImageEditor(page, fixture);
    const link = page.getByRole("link", { name: "Generate campaign photography" });
    if (isMobile) await link.tap();
    else await link.press("Enter");

    const busy = page.getByRole("status", { name: "Opening Photography", exact: true });
    await expect(busy).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Photography", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save draft" })).toBeHidden();
    await expect.poll(gate.reads).toBeGreaterThan(0);

    gate.release();
    await expect(page.getByRole("heading", { name: "New product photograph", exact: true })).toBeVisible();
    await expect(busy).toBeHidden();
    await expect(page).toHaveURL(destination =>
      destination.pathname === "/brands/studio/photography" &&
      destination.searchParams.get("workspace") === workspace && destination.searchParams.get("campaign") === campaign);
    await page.goBack();
    await expect(page).toHaveURL(url);
    await expect(page.getByRole("button", { name: "Save draft" })).toBeVisible();
    await expect(page.getByRole("status", { name: /^Opening / })).toHaveCount(0);
    expect(fixture.errors).toEqual([]);
  } finally {
    gate.release();
    await fixture.close();
  }
});

test("sidebar navigation highlights the destination and the latest click wins on a slow route", async ({ page, isMobile }) => {
  const fixture = await startMerchantFixture();
  const first = await holdRoute(page, "/brands/settings");
  const second = await holdRoute(page, "/brands/products");
  try {
    const { workspace } = await openImageEditor(page, fixture);
    let nav = await openTools(page, isMobile);
    const settings = nav.getByRole("link", { name: "Settings", exact: true });
    if (isMobile) await settings.tap();
    else await settings.click();
    await expect(page.getByRole("status", { name: "Opening Settings", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Settings", exact: true })).toBeVisible();
    nav = await openTools(page, isMobile);
    await expect(nav.getByRole("link", { name: "Settings", exact: true })).toHaveAttribute("aria-current", "page");
    await expect.poll(first.reads).toBeGreaterThan(0);

    const products = nav.getByRole("link", { name: "Products", exact: true });
    if (isMobile) await products.tap();
    else await products.click();
    await expect(page.getByRole("status", { name: "Opening Products", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Products", exact: true })).toBeVisible();
    await expect(page.getByRole("status", { name: "Opening Settings", exact: true })).toHaveCount(0);
    await expect.poll(second.reads).toBeGreaterThan(0);

    second.release();
    first.release();
    await expect(page.getByRole("heading", { name: "Add a product", exact: true })).toBeVisible();
    await expect(page).toHaveURL(fixture.origin + "/brands/products?workspace=" + workspace);
    await expect(page.getByRole("status", { name: /^Opening / })).toHaveCount(0);
    nav = await openTools(page, isMobile);
    await expect(nav.getByRole("link", { name: "Products", exact: true })).toHaveAttribute("aria-current", "page");
    expect(fixture.errors).toEqual([]);
  } finally {
    first.release();
    second.release();
    await fixture.close();
  }
});

test("the campaign overview button can switch back to the campaign list on the same route", async ({ page, isMobile }) => {
  const fixture = await startMerchantFixture();
  let listGate;
  try {
    const { workspace, campaign } = await openImageEditor(page, fixture);
    const overview = page.getByRole("link", { name: "Campaign overview and downloads" });
    if (isMobile) await overview.tap();
    else await overview.click();
    await expect(page).toHaveURL(url => url.pathname === "/brands/campaigns" && url.searchParams.get("campaign") === campaign);
    await expect(page.getByRole("heading", { name: "Ribbed wool campaign" })).toBeVisible();
    listGate = await holdRoute(page, "/brands/campaigns");
    const nav = await openTools(page, isMobile);
    const list = nav.getByRole("link", { name: "Campaign Builder", exact: true });
    if (isMobile) await list.tap();
    else await list.click();
    await expect(page.getByRole("status", { name: "Opening Campaign Builder" })).toBeVisible();
    await expect.poll(listGate.reads).toBeGreaterThan(0);
    listGate.release();
    await expect(page.getByRole("heading", { name: "Saved campaigns", exact: true })).toBeVisible();
    await expect(page.getByRole("status", { name: /^Opening / })).toHaveCount(0);
    await expect(page).toHaveURL(fixture.origin + "/brands/campaigns?workspace=" + workspace);
    expect(fixture.errors).toEqual([]);
  } finally {
    listGate?.release();
    await fixture.close();
  }
});
