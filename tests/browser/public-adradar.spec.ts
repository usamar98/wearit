import { expect, test } from "@playwright/test";

test("keyword and market load image and playable video ads on the AdRadar page", async ({ page }) => {
  const searches: unknown[] = [];
  await page.route("**/api/adradar/search", async (route) => {
    searches.push(route.request().postDataJSON());
    expect(route.request().method()).toBe("POST");
    const shared = { platform: "Meta Ad Library", copy: "Creative playback fixture.", provenance: "live" };
    await route.fulfill({ json: { coverage: "live", unavailableSources: [], ads: [
      { ...shared, id: "11", advertiser: "Image advertiser", source: "https://www.facebook.com/ads/library/?id=11", media: { kind: "image", url: "/editorial/off-duty.webp" } },
      { ...shared, id: "12", advertiser: "Video advertiser", source: "https://www.facebook.com/ads/library/?id=12", media: { kind: "video", url: "/brands-examples/motion.webm", poster: "/home-studio/motion-poster.webp" } },
      { ...shared, id: "13", advertiser: "Text advertiser", source: "https://www.facebook.com/ads/library/?id=13", media: null },
    ] } });
  });
  await page.goto("/adradar");
  const section = page.getByRole("region", { name: "AdRadar", exact: true });
  const featured = section.getByRole("list", { name: "Featured advertisements" });
  const cards = featured.getByRole("listitem");
  await expect(cards).toHaveCount(3);
  for (const platform of ["YouTube", "TikTok", "Meta"]) {
    const card = cards.filter({ has: page.getByText(platform, { exact: true }) });
    await expect(card.getByText(platform, { exact: true })).toBeVisible();
    await expect(card.getByText("Campaign archive", { exact: true })).toBeVisible();
  }
  const form = section.getByRole("form", { name: "Public ad search" });
  await form.getByLabel("Brand or product keyword").fill("silk & satin");
  await form.getByRole("combobox", { name: "Market", exact: true }).selectOption("DE");
  expect(searches).toEqual([]);
  await form.getByRole("button", { name: "Search ads" }).click();
  const results = section.getByRole("list", { name: "Matching advertisements" });
  await expect(results.getByRole("listitem")).toHaveCount(3);
  await expect(section.getByRole("status")).toHaveText("3 ads for “silk & satin” in Germany");
  const textOnly = results.getByRole("listitem").filter({ hasText: "Text advertiser" });
  await expect(textOnly).toContainText("The source supplied text only.");
  await expect(textOnly.locator("img, video, iframe")).toHaveCount(0);
  await expect(section.getByRole("link", { name: "Open this search in AdRadar" })).toHaveCount(0);
  await expect(section.getByRole("list", { name: "Featured advertisements" })).toHaveCount(0);
  const image = results.getByRole("img", { name: "Advertisement from Image advertiser" });
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  const video = results.locator("video");
  await expect(video).toHaveAttribute("controls", "");
  await video.evaluate(async (el: HTMLVideoElement) => { el.muted = true; await el.play(); });
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(0);
  expect(searches).toEqual([{ query: "silk & satin", country: "DE" }]);
  await expect(page).toHaveURL(url => url.pathname === "/adradar" && url.searchParams.get("q") === "silk & satin");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test("new searches replace prior requests, and errors and empty results stay on WearBrief", async ({ page }) => {
  let release!: () => void;
  const slowReply = new Promise<void>(resolve => { release = resolve; });
  const searched: string[] = [];
  await page.route("**/api/adradar/search", async route => {
    const { query } = route.request().postDataJSON();
    searched.push(query);
    if (query === "delayed") {
      await slowReply;
      await route.fulfill({ json: { ads: [], coverage: "live", unavailableSources: [] } }).catch(() => {});
    } else if (query === "busy") {
      await route.fulfill({ status: 429, json: { error: "Search limit reached. Try again shortly." } });
    } else {
      await route.fulfill({ json: { ads: [], coverage: "archive", unavailableSources: ["TikTok"] } });
    }
  });
  await page.goto("/adradar");
  const form = page.getByRole("form", { name: "Public ad search" });
  const keyword = form.getByLabel("Brand or product keyword");
  const submit = form.getByRole("button", { name: "Search ads" });
  await keyword.fill("delayed");
  await submit.click();
  await expect(page.getByRole("status")).toContainText("Searching for “delayed”");
  await submit.click();
  await keyword.fill("busy");
  await submit.click();
  await expect(page.getByRole("status")).toContainText("Search limit reached.");
  release();
  await keyword.fill("no matches");
  await submit.click();
  await expect(page.getByRole("status")).toHaveText("No matching ads for “no matches” in all markets.");
  await expect(page.getByText(/Live coverage is unavailable for TikTok/)).toBeVisible();
  await expect(page.getByRole("list", { name: "Matching advertisements" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/adradar\?q=no\+matches&country=ALL$/);
  expect(searched).toEqual(["delayed", "busy", "no matches"]);
});

test("an archive deep link shows its campaign and opens the embedded player only on request", async ({ page }) => {
  const embeds: string[] = [];
  await page.route("https://www.youtube-nocookie.com/embed/**", async route => {
    embeds.push(route.request().url());
    await route.fulfill({ body: "<html lang='en'><title>Creative playback fixture</title></html>", contentType: "text/html" });
  });
  await page.goto("/adradar?q=denim&country=US");
  const result = page.getByRole("list", { name: "Matching advertisements" }).getByRole("listitem").filter({ hasText: /Levi/i }).first();
  const play = result.getByRole("button", { name: /Play advertisement from/i });
  await expect(play).toBeVisible();
  expect(embeds).toEqual([]);
  await play.click();
  await expect(result.locator("iframe")).toHaveAttribute("src", /^https:\/\/www\.youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{11}\?/);
  await expect.poll(() => embeds.length).toBe(1);
  await expect(page).toHaveURL(/\/adradar\?q=denim&country=US$/);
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
  test("the native form opens matching archived ads inside WearBrief", async ({ page }) => {
    await page.goto("/adradar");
    const form = page.getByRole("form", { name: "Public ad search" });
    await form.getByLabel("Brand or product keyword").fill("denim");
    await form.getByRole("combobox", { name: "Market", exact: true }).selectOption("US");
    await form.getByRole("button", { name: "Search ads" }).click();
    await expect(page).toHaveURL(/\/adradar\?q=denim&country=US/);
    await expect(page.getByRole("list", { name: "Matching advertisements" })).toContainText(/Levi/i);
  });
});
