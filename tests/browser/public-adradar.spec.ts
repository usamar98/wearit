import { expect, test } from "@playwright/test";

test("homepage ad research opens market-specific source searches and carries intent to the workspace", async ({ page }) => {
  const providerRequests: string[] = [];
  page.on("request", (request) => {
    if (/\/api\/brands\/radar|scrapecreators\.com|www\.facebook\.com|library\.tiktok\.com/.test(request.url())) {
      providerRequests.push(request.url());
    }
  });
  await page.goto("/");
  const section = page.locator("#adradar");
  const form = section.getByRole("form", { name: "Public ad search" });
  await form.getByLabel("Brand or product keyword").fill("silk & satin");
  await form.getByLabel("Market").selectOption("DE");
  await form.getByRole("button", { name: "Find ad libraries" }).click();
  const meta = new URL((await section.getByRole("link", { name: /Meta Ad Library/ }).getAttribute("href"))!);
  expect([meta.hostname, meta.searchParams.get("q"), meta.searchParams.get("country")]).toEqual(["www.facebook.com", "silk & satin", "DE"]);
  const tiktok = new URL((await section.getByRole("link", { name: /TikTok Ad Library/ }).getAttribute("href"))!);
  expect([tiktok.hostname, tiktok.searchParams.get("adv_name"), tiktok.searchParams.get("region")]).toEqual(["library.tiktok.com", "silk & satin", "DE"]);
  await expect(section.getByRole("link", { name: /in my workspace/ })).toHaveAttribute("href", "/brands/intelligence/ads?q=silk+%26+satin&country=DE");
  await form.getByLabel("Market").selectOption("US");
  await form.getByRole("button", { name: "Find ad libraries" }).click();
  await expect(section.getByRole("link", { name: /TikTok Ad Library/ })).toHaveCount(0);
  await expect(section.getByText(/Choose a European market/)).toBeVisible();
  expect(providerRequests).toEqual([]);
});

test("a visitor keeps real source links and editable creative notes in a local notebook", async ({ page }) => {
  await page.goto("/adradar?q=velvet&country=GB");
  await expect(page.getByRole("heading", { name: "AdRadar", exact: true })).toBeVisible();
  await expect(page.getByLabel("Brand or product keyword")).toHaveValue("velvet");
  await expect(page.getByRole("combobox", { name: "Market", exact: true })).toHaveValue("GB");
  const form = page.getByRole("form", { name: "Save an ad reference" });
  const url = form.getByLabel("Ad library link");
  const save = form.getByRole("button", { name: "Save reference" });
  await url.fill("https://example.com/ads/library/?id=12345");
  await save.click();
  await expect(page.getByText(/Paste a link to an individual/)).toBeVisible();
  await url.fill("https://www.facebook.com/ads/library/?id=12345&ref=example");
  await form.getByLabel(/Creative note/).fill("Compare the opening fabric close-up.");
  await save.click();
  await page.reload();
  const notes = page.getByRole("list", { name: "Saved ad references" });
  await expect(notes.getByRole("link", { name: "Meta ad 12345" })).toHaveAttribute("href", "https://www.facebook.com/ads/library/?id=12345");
  await expect(notes).toContainText("Compare the opening fabric close-up.");
  await url.fill("https://www.facebook.com/ads/library/?id=12345");
  await form.getByLabel(/Creative note/).fill("Test a full-length opening shot.");
  await save.click();
  await expect(notes.getByRole("listitem")).toHaveCount(1);
  await expect(notes).toContainText("Test a full-length opening shot.");
  await notes.getByRole("button", { name: "Remove Meta ad 12345" }).click();
  await expect(notes).toHaveCount(0);
});

test.describe("public ad search without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("submitting from the homepage renders both sources on the public page", async ({ page }) => {
    await page.goto("/");
    const form = page.getByRole("form", { name: "Public ad search" });
    await form.getByLabel("Brand or product keyword").fill("occasion wear");
    await form.getByLabel("Market").selectOption("FR");
    await form.getByRole("button", { name: "Find ad libraries" }).click();
    await expect(page).toHaveURL(/\/adradar\?q=occasion\+wear&country=FR/);
    await expect(page.getByRole("link", { name: /Meta Ad Library/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /TikTok Ad Library/ })).toBeVisible();
  });
});
