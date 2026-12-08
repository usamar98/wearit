import { expect, test } from "@playwright/test";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

function gate() {
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  return { wait, release };
}

test("Create campaign responds immediately and streams the verified workspace before activity arrives", async ({ page, isMobile }) => {
  const workspaceRoute = gate();
  const activity = gate();
  const fixture = await startMerchantFixture({
    onDataRead: table => table === "brand_jobs" ? activity.wait : undefined,
  });
  const banner = page.getByRole("banner");
  async function selectBrands() {
    if (isMobile) await banner.getByLabel("Open menu", { exact: true }).click();
    const nav = banner.getByRole("navigation", { name: isMobile ? "More navigation" : "Main navigation" });
    const toggle = nav.locator("summary").filter({ hasText: "Solutions" });
    if (isMobile) await toggle.tap();
    else await toggle.press("Enter");
    const link = nav.getByRole("link", { name: "Create campaign", exact: true });
    await expect(link).toHaveAttribute("href", "/brands/dashboard?new=1");
    if (isMobile) await link.tap();
    else await link.press("Enter");
  }
  try {
    await page.route(url => url.pathname === "/brands/dashboard", async route => {
      if (route.request().headers().rsc === "1") {
        await workspaceRoute.wait;
      }
      await route.continue();
    });
    const session = await page.request.post(fixture.origin + "/auth/login", {
      form: { email: fixture.email, password: fixture.password, next: "/" }, maxRedirects: 0,
    });
    expect(session.status()).toBe(303);
    const created = await page.request.post(fixture.origin + "/api/brands/workspace", {
      data: { action: "create", name: "Header Studio" },
    });
    expect(created.ok()).toBe(true);
    await page.goto(fixture.origin + "/account");
    await selectBrands();
    await expect(page.getByText("Opening brand workspace…", { exact: true })).toBeVisible();
    workspaceRoute.release();
    await expect(page.getByRole("heading", { name: "Campaigns", exact: true, level: 1 })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Studio tools" }).getByRole("link", { name: "Create campaign", exact: true })).toBeVisible();
    await expect(page.getByText("Loading workspace activity…", { exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Campaigns tools" }).getByRole("link", { name: "Campaign Planner" })).toBeVisible();
    if (isMobile) await page.getByRole("button", { name: "Workspace menu" }).tap();
    await expect(page.getByRole("navigation", { name: "Business workspace" }).getByRole("link")).toHaveCount(6);
    const studio = page.getByRole("region", { name: "Creative studio", exact: true });
    await expect(studio.getByRole("link", { name: "Create product photography" })).toBeVisible();
    await expect(studio.getByRole("link", { name: "Create a video ad" })).toBeVisible();
    activity.release();
    await expect(page.getByRole("heading", { name: "Recent campaigns", exact: true })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(fixture.origin + "/account");
    expect(fixture.errors).toEqual([]);
  } finally {
    workspaceRoute.release();
    activity.release();
    await fixture.close();
  }
});

test("Create campaign follows the visitor’s current session across login and revocation", async ({ page }, info) => {
  const fixture = await startMerchantFixture();
  const banner = page.getByRole("banner");
  const login = banner.getByRole("link", { name: "Log in", exact: true });
  const signup = banner.getByRole("link", { name: "Sign up", exact: true });
  const marketingHeading = page.getByRole("heading", { name: /Your product\. Your brand\./ });

  async function followBrands() {
    const mobile = info.project.name === "mobile";
    if (mobile) await banner.getByLabel("Open menu", { exact: true }).click();
    const nav = banner.getByRole("navigation", { name: mobile ? "More navigation" : "Main navigation" });
    await nav.locator("summary").filter({ hasText: "Solutions" }).click();
    const link = nav.getByRole("link", { name: "Create campaign", exact: true });
    await expect(link).toHaveAttribute("href", "/brands/dashboard?new=1");
    await link.click();
  }

  async function expectStatus(signedIn) {
    const response = await page.request.get(fixture.origin + "/api/auth/status");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toMatch(/\bprivate\b/);
    expect(response.headers()["cache-control"]).toMatch(/\bno-store\b/);
    expect(await response.json()).toEqual({ signedIn });
  }

  try {
    await test.step("a guest is asked to sign in to the requested workspace", async () => {
      await page.goto(fixture.origin);
      await expectStatus(false);
      await expect(login).toBeVisible();
      await expect(signup).toBeVisible();
      await followBrands();
      await expect(page).toHaveURL(url => url.pathname === "/login" && url.searchParams.get("next") === "/brands/dashboard?new=1");
      await expect(page.locator('input[name="next"]')).toHaveValue("/brands/dashboard?new=1");
    });

    await test.step("a signed-in visitor goes straight to their workspace", async () => {
      await page.getByLabel("Email address").fill(fixture.email);
      await page.getByLabel("Password", { exact: true }).fill(fixture.password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page).toHaveURL(fixture.origin + "/brands/dashboard?new=1");
      await expectStatus(true);
      await page.goto(fixture.origin);
      await expect(banner.locator('a[href="/account"]')).toBeVisible();
      await expect(login).toHaveCount(0);
      await expect(signup).toHaveCount(0);
      await followBrands();
      await expect(page).toHaveURL(fixture.origin + "/brands/dashboard?new=1");
      await page.getByLabel("Brand or studio name").fill("Navigation Studio");
      await page.getByRole("button", { name: "Create workspace", exact: true }).click();
      const overview = page.getByRole("heading", { name: "Campaigns", exact: true, level: 1 });
      await expect(overview).toBeVisible();
      await expect(page).toHaveURL(url => url.pathname === "/brands/dashboard" && url.searchParams.get("new") === "1" && Boolean(url.searchParams.get("workspace")));

      // A bookmark or an unpersonalized link reaches the same workspace.
      const workspace = new URL(page.url()).searchParams.get("workspace");
      expect(workspace).toBeTruthy();
      const query = new URLSearchParams({ workspace }).toString();
      await page.goto(fixture.origin + "/brands?" + query);
      await expect(page).toHaveURL(fixture.origin + "/brands/dashboard?" + query);
      await expect(marketingHeading).toHaveCount(0);
      await expect(overview).toBeVisible();
      await expect(page.getByRole("main").getByText("Navigation Studio", { exact: true }).filter({ visible: true }).first()).toBeVisible();
    });

    await test.step("the personal account opens the signed-in brand dashboard in one click", async () => {
      await page.goto(fixture.origin + "/account");
      const shortcuts = page.getByRole("navigation", { name: "Workspaces and wardrobe" });
      await expect(shortcuts.getByRole("link", { name: /Virtual fitting room/ })).toHaveAttribute("href", "/try-on");
      await expect(shortcuts.getByRole("link", { name: /Personal closet/ })).toHaveAttribute("href", "/closet");
      await expect(shortcuts.getByRole("link", { name: /Saved looks/ })).toHaveAttribute("href", "/saved");
      await shortcuts.getByRole("link", { name: /Brand workspace/ }).click();
      await expect(page).toHaveURL(url => url.pathname === "/brands/dashboard");
      await expect(page.getByRole("heading", { name: "Campaigns", exact: true, level: 1 })).toBeVisible();
    });

    await test.step("a revoked session sees the public page and must log in for the workspace", async () => {
      fixture.revokeSession();
      await page.goto(fixture.origin + "/brands");
      await expect(page).toHaveURL(fixture.origin + "/brands");
      await expect(marketingHeading).toBeVisible();
      await expectStatus(false);
      await expect(login).toBeVisible();
      await expect(signup).toBeVisible();
      await page.goto(fixture.origin + "/brands/dashboard");
      await expect(page).toHaveURL((url) =>
        url.pathname === "/login" && url.searchParams.get("next") === "/brands/dashboard");
    });
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});
