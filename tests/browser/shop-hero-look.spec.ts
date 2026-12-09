import { expect, test, type Page } from "@playwright/test";
import { seasonalLooks } from "../../src/lib/event-looks";
import type { Offer } from "../../src/lib/shopping/types";

const christmas = seasonalLooks.christmas;
const chosenOutfit = (page: Page, name: "Men’s outfit" | "Women’s outfit") =>
  page.getByRole("button", { name, exact: true });
const owned = (page: Page, label: string) =>
  page.getByRole("checkbox", { name: "I own " + label, exact: true });
const budget = (page: Page) => page.getByLabel(/Maximum budget/);

test("an entirely owned look has zero shopping cost and survives switching outfits and refreshing", async ({ page }) => {
  const paid: string[] = [];
  await page.route(/\/api\/(?:shopping|styling|try-on)(?:[/?]|$)/, (route) => {
    paid.push(route.request().url());
    return route.fulfill({ status: 503, json: { error: "Unexpected provider request" } });
  });
  await page.route("**/api/closet", (route) =>
    route.fulfill({ status: 401, json: { error: "Sign in" } }),
  );
  await page.goto("/builder?look=" + christmas.id + "&budget=73.25");
  await chosenOutfit(page, "Women’s outfit").click();
  await expect(budget(page)).toHaveValue("73.25");
  await budget(page).fill("0");
  for (const piece of christmas.outfits.women) await owned(page, piece.label).check();
  await expect(page.getByRole("heading", { name: "$0.00 USD" })).toBeVisible();

  await chosenOutfit(page, "Men’s outfit").click();
  for (const piece of christmas.outfits.men) await expect(owned(page, piece.label)).not.toBeChecked();
  for (const piece of christmas.outfits.women) await expect(owned(page, piece.label)).toHaveCount(0);
  await chosenOutfit(page, "Women’s outfit").click();
  await page.reload();
  await expect(budget(page)).toHaveValue("0");
  for (const piece of christmas.outfits.women) await expect(owned(page, piece.label)).toBeChecked();
  await expect(page.getByRole("heading", { name: "$0.00 USD" })).toBeVisible();
  expect(paid).toEqual([]);
});

test("sign-in returns to the selected look and retailer searches cover only its missing pieces within the total budget", async ({ page }) => {
  let signedIn = false;
  const queries: string[] = [];
  const unexpected: string[] = [];
  await page.route("**/api/closet", (route) => signedIn
    ? route.fulfill({ json: { garments: [] } })
    : route.fulfill({ status: 401, json: { error: "Sign in" } }));
  await page.route(/\/api\/(?:styling|try-on)(?:[/?]|$)/, (route) => {
    unexpected.push(route.request().url());
    return route.fulfill({ status: 503, json: { error: "Unexpected provider request" } });
  });
  await page.route("**/api/shopping", async (route) => {
    const request = route.request();
    const data = await new Response(new Uint8Array(request.postDataBuffer()!), {
      headers: { "content-type": request.headers()["content-type"] },
    }).formData();
    const query = String(data.get("query"));
    queries.push(query);
    if (!signedIn) return route.fulfill({ status: 401, json: { error: "Sign in to search" } });
    const piece = christmas.outfits.men.find((item) => item.query === query);
    if (!piece) return route.fulfill({ status: 400, json: { error: "Unexpected piece" } });
    const total = piece.id === "shirt" ? 2750 : 2950;
    const offer: Offer = {
      id: crypto.randomUUID(), title: piece.label, category: piece.category,
      merchant: "Fixture retailer", url: "https://retailer.example/" + piece.id,
      priceCents: total - 200, shippingCents: 200, totalCents: total,
      oldCents: null, delivery: null, rating: null, brand: null,
      condition: null, image: null, currency: "USD", market: "US",
      source: "serpapi", checkedAt: "2026-12-01T12:00:00Z", match: "similar", compare: null,
    };
    return route.fulfill({ json: { id: offer.id, status: "done", offers: [offer], label: query } });
  });
  const ownPieces = christmas.outfits.men.filter((piece) => ["sweater", "shoes"].includes(piece.id));
  const missing = christmas.outfits.men.filter((piece) => !ownPieces.includes(piece));
  expect(missing.map((piece) => piece.id).sort()).toEqual(["shirt", "trousers"]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/personal");
  await page.getByLabel("My outfit budget (USD)").fill("54.75");
  const carousel = page.getByRole("region", { name: "Event outfit inspiration" });
  const shop = carousel.getByRole("button", { name: "Shop this look", exact: true });
  const slideCount = await carousel.getByRole("group", { includeHidden: true }).count();
  for (let i = 0; i < slideCount; i++) {
    if (await shop.getAttribute("value") === christmas.id) break;
    await carousel.getByRole("button", { name: "Next editorial look" }).click();
  }
  await expect(shop).toHaveAttribute("value", christmas.id);
  await shop.click();
  await expect(page).toHaveURL((url) => url.pathname === "/builder"
    && url.searchParams.get("look") === christmas.id);
  await chosenOutfit(page, "Men’s outfit").click();
  await expect(budget(page)).toHaveValue("54.75");
  for (const piece of ownPieces) await owned(page, piece.label).check();
  expect(queries).toEqual([]);
  const search = page.getByRole("button", { name: /Find missing pieces.*2 search credits/i });
  await search.click();
  const signIn = page.getByRole("alert").getByRole("link", { name: "Sign in" });
  await signIn.click();
  await expect(page).toHaveURL((url) => url.pathname === "/login");
  const next = new URL(page.url()).searchParams.get("next");
  expect(next).toMatch(/^\/builder\?/);
  expect(queries).toEqual([missing[0].query]);
  signedIn = true;
  await page.goto(next!);
  await expect(chosenOutfit(page, "Men’s outfit")).toHaveAttribute("aria-pressed", "true");
  await expect(budget(page)).toHaveValue("54.75");
  for (const piece of ownPieces) await expect(owned(page, piece.label)).toBeChecked();
  for (const piece of missing) await expect(owned(page, piece.label)).not.toBeChecked();
  await search.click();
  await expect(page.getByText(/couldn’t find a complete set/)).toBeVisible();
  await budget(page).fill("60");
  await expect(page.getByRole("heading", { name: "$57.00 USD" })).toBeVisible();
  await expect(page.getByText("$3.00 left in your budget", { exact: true })).toBeVisible();
  for (const piece of missing) {
    await expect(page.getByRole("heading", { name: piece.label, exact: true })).toBeVisible();
    await expect(page.locator('a[href="https://retailer.example/' + piece.id + '"]')).toHaveText(/View product/);
  }
  expect(queries).toEqual([missing[0].query, ...missing.map((piece) => piece.query)]);
  expect(unexpected).toEqual([]);
});

test("signed-in shoppers can match individual garments and save an all-closet look", async ({ page }) => {
  const pieces = christmas.outfits.men;
  const garments = pieces.map((piece, i) => ({
    id: "11111111-1111-4111-8111-" + String(i + 1).padStart(12, "0"),
    name: "My " + piece.label.toLowerCase(), category: piece.category, photoId: null,
  }));
  const paid: string[] = [];
  const saves: Record<string, unknown>[] = [];
  await page.route("**/api/closet", (route) => route.fulfill({ json: { garments } }));
  await page.route("**/api/closet/outfits", (route) => {
    saves.push(route.request().postDataJSON());
    return route.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222" } });
  });
  await page.route(/\/api\/(?:shopping|styling|try-on)(?:[/?]|$)/, (route) => {
    paid.push(route.request().url());
    return route.fulfill({ status: 503, json: { error: "Unexpected provider request" } });
  });
  await page.goto("/builder?look=" + christmas.id + "&outfit=men&budget=0");
  for (const [i, piece] of pieces.entries()) {
    await owned(page, piece.label).check();
    const match = page.getByLabel("Closet garment for " + piece.label);
    const used = garments.slice(0, i).filter((item) => item.category === piece.category);
    for (const garment of used)
      await expect(match.locator('option[value="' + garment.id + '"]')).toHaveCount(0);
    await match.selectOption(garments[i].id);
  }
  await page.reload();
  for (const [i, piece] of pieces.entries())
    await expect(page.getByLabel("Closet garment for " + piece.label))
      .toHaveValue(garments[i].id);
  await expect(page.getByRole("heading", { name: "$0.00 USD" })).toBeVisible();
  await page.getByRole("button", { name: "Save outfit", exact: true }).click();
  await expect(page.getByRole("link", { name: "View saved outfit" })).toBeVisible();
  expect(saves).toHaveLength(1);
  expect(saves[0]).toMatchObject({ budgetCents: 0, garmentIds: garments.map((g) => g.id), offerIds: [] });
  expect(paid).toEqual([]);
});
