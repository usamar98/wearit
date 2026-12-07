import { expect, test } from "@playwright/test";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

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

      // A bookmark or an unpersonalized link reaches the same workspace.
      const workspace = new URL(page.url()).searchParams.get("workspace");
      expect(workspace).toBeTruthy();
      const query = new URLSearchParams({ workspace }).toString();
      await page.goto(fixture.origin + "/brands?" + query);
      await expect(page).toHaveURL(fixture.origin + "/brands/dashboard?" + query);
      await expect(marketingHeading).toHaveCount(0);
      await expect(overview).toBeVisible();
      await expect(page.getByRole("main").getByText("Navigation Studio", { exact: true }).first()).toBeVisible();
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
