import { expect, test } from "@playwright/test";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

function gate() {
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  return { wait, release };
}

test("For Brands responds immediately and streams the verified workspace before activity arrives", async ({ page, isMobile }) => {
  const guestRoute = gate();
  const workspaceRoute = gate();
  const activity = gate();
  const fixture = await startMerchantFixture({
    onDataRead: table => table === "brand_jobs" ? activity.wait : undefined,
  });
  const banner = page.getByRole("banner");
  async function selectBrands(destination) {
    if (isMobile) await banner.getByLabel("Open menu", { exact: true }).click();
    const link = banner.getByRole("navigation", { name: isMobile ? "More navigation" : "Main navigation" })
      .getByRole("link", { name: "For Brands", exact: true });
    await expect(link).toHaveAttribute("href", destination);
    if (isMobile) await link.tap();
    else await link.press("Enter");
  }
  try {
    await page.route(url => ["/brands", "/brands/dashboard"].includes(url.pathname), async route => {
      if (route.request().headers().rsc === "1") {
        await (new URL(route.request().url()).pathname === "/brands" ? guestRoute.wait : workspaceRoute.wait);
      }
      await route.continue();
    });
    const status = page.waitForResponse(response => response.url() === fixture.origin + "/api/auth/status");
    await page.goto(fixture.origin);
    await status;
    await selectBrands("/brands");
    await expect(page.getByText("Opening WearBrief for Brands…", { exact: true })).toBeVisible();
    guestRoute.release();
    await expect(page.getByRole("heading", { name: /Your product\. Your brand\./ })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(fixture.origin + "/");

    const session = await page.request.post(fixture.origin + "/auth/login", {
      form: { email: fixture.email, password: fixture.password, next: "/" }, maxRedirects: 0,
    });
    expect(session.status()).toBe(303);
    const created = await page.request.post(fixture.origin + "/api/brands/workspace", {
      data: { action: "create", name: "Header Studio" },
    });
    expect(created.ok()).toBe(true);
    await page.goto(fixture.origin + "/account");
    await selectBrands("/brands/dashboard");
    await expect(page.getByText("Opening brand workspace…", { exact: true })).toBeVisible();
    workspaceRoute.release();
    await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Create a campaign", exact: true })).toBeVisible();
    await expect(page.getByText("Loading workspace activity…", { exact: true })).toBeVisible();
    const studio = page.getByRole("region", { name: "Creative studio", exact: true });
    await expect(studio.getByRole("link", { name: "Create product photography" })).toBeVisible();
    await expect(studio.getByRole("link", { name: "Create a video ad" })).toBeVisible();
    activity.release();
    await expect(page.getByRole("heading", { name: "Recent campaigns", exact: true })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(fixture.origin + "/account");
    expect(fixture.errors).toEqual([]);
  } finally {
    guestRoute.release();
    workspaceRoute.release();
    activity.release();
    await fixture.close();
  }
});

test("For Brands follows the visitor’s current session across login and revocation", async ({ page }, info) => {
  const fixture = await startMerchantFixture();
  const banner = page.getByRole("banner");
  const login = banner.getByRole("link", { name: "Log in", exact: true });
  const signup = banner.getByRole("link", { name: "Sign up", exact: true });
  const marketingHeading = page.getByRole("heading", { name: /Your product\. Your brand\./ });

  async function followBrands(destination) {
    const mobile = info.project.name === "mobile";
    if (mobile) await banner.getByLabel("Open menu", { exact: true }).click();
    const nav = banner.getByRole("navigation", { name: mobile ? "More navigation" : "Main navigation" });
    const link = nav.getByRole("link", { name: "For Brands", exact: true });
    await expect(link).toHaveAttribute("href", destination);
    await link.click();
    await expect(page).toHaveURL(fixture.origin + destination);
  }

  async function expectStatus(signedIn) {
    const response = await page.request.get(fixture.origin + "/api/auth/status");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toMatch(/\bprivate\b/);
    expect(response.headers()["cache-control"]).toMatch(/\bno-store\b/);
    expect(await response.json()).toEqual({ signedIn });
  }

  try {
    await test.step("a guest opens the public brand page", async () => {
      await page.goto(fixture.origin);
      await expectStatus(false);
      await expect(login).toBeVisible();
      await expect(signup).toBeVisible();
      await followBrands("/brands");
      await expect(marketingHeading).toBeVisible();
    });

    await test.step("a signed-in visitor goes straight to their workspace", async () => {
      await page.goto(fixture.origin + "/login?next=%2F");
      await page.getByLabel("Email address").fill(fixture.email);
      await page.getByLabel("Password", { exact: true }).fill(fixture.password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page).toHaveURL(fixture.origin + "/");
      await expectStatus(true);
      await expect(banner.locator('a[href="/account"]')).toBeVisible();
      await expect(login).toHaveCount(0);
      await expect(signup).toHaveCount(0);
      await followBrands("/brands/dashboard");
      await page.getByLabel("Brand or studio name").fill("Navigation Studio");
      await page.getByRole("button", { name: "Create workspace", exact: true }).click();
      const overview = page.getByRole("heading", { name: "Overview", exact: true });
      await expect(overview).toBeVisible();
      await expect(page).toHaveURL(url => url.pathname === "/brands/dashboard" && Boolean(url.searchParams.get("workspace")));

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
      await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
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
