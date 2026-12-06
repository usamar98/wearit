import { expect, test, type Page, type Request } from "@playwright/test";
import type { Offer, Plan } from "../../src/lib/shopping/types";

const shirt = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "My navy shirt",
  category: "tops",
  photoId: null,
};
const savedId = "22222222-2222-4222-8222-222222222222";
const coat: Offer = {
  id: "33333333-3333-4333-8333-333333333333",
  title: "Tan wool coat",
  merchant: "Test retailer",
  url: "https://retailer.com/coat",
  category: "tops",
  currency: "USD",
  priceCents: 3700,
  totalCents: 4000,
  market: "US",
  source: "serpapi",
  checkedAt: "2026-12-01T12:00:00Z",
  delivery: null,
  shippingCents: 300,
  image: null,
  oldCents: null,
  rating: null,
  brand: null,
  condition: null,
  match: "similar",
  compare: null,
};
const shoes: Offer = {
  ...coat,
  id: "44444444-4444-4444-8444-444444444444",
  title: "Suede loafers",
  category: "shoes",
  url: "https://retailer.com/loafers",
  priceCents: 2000,
  totalCents: 2200,
};
async function form(request: Request) {
  return new Response(new Uint8Array(request.postDataBuffer()!), {
    headers: { "content-type": request.headers()["content-type"] },
  }).formData();
}
async function closet(page: Page) {
  await page.route("**/api/closet", (route) =>
    route.fulfill({ json: { garments: [shirt] } }),
  );
}

test("plan and save an entirely owned outfit with a zero budget", async ({
  page,
}) => {
  await closet(page);
  const paid: string[] = [];
  const saves: Record<string, unknown>[] = [];
  page.on("request", (req) => {
    if (/\/api\/(shopping|styling)(\?|$)/.test(req.url())) paid.push(req.url());
  });
  await page.route("**/api/closet/outfits", (route) => {
    saves.push(route.request().postDataJSON());
    return route.fulfill({ json: { id: savedId } });
  });
  await page.goto("/builder?pin=" + shirt.id + "&budget=0");
  await expect(page.getByLabel("Pinned outfit pieces")).toContainText(
    "My navy shirt",
  );
  await expect(page.getByRole("heading", { name: "$0.00 USD" })).toBeVisible();
  await page.getByLabel("Outfit name").fill("Navy shirt day");
  await page.getByRole("button", { name: "Save outfit", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "View saved outfit" }),
  ).toHaveAttribute("href", "/saved?collection=" + savedId);
  expect(paid).toEqual([]);
  expect(saves).toHaveLength(1);
  expect(saves[0]).toMatchObject({
    name: "Navy shirt day",
    market: "US",
    budgetCents: 0,
    garmentIds: [shirt.id],
    offerIds: [],
  });
});

test("pay for missing pieces only, retry one interrupted lookup and keep the outfit under budget", async ({
  page,
}) => {
  await closet(page);
  const calls: { query: string; key: string }[] = [];
  const saves: Record<string, unknown>[] = [];
  const plan: Plan = {
    name: "Layered outfit",
    pieces: [
      { category: "tops", query: "navy shirt", label: "Shirt" },
      { category: "tops", query: "tan coat", label: "Coat" },
      { category: "shoes", query: "suede loafers", label: "Footwear" },
    ],
  };
  await page.route("**/api/styling", (route) =>
    route.fulfill({ json: { plan } }),
  );
  await page.route("**/api/shopping", async (route) => {
    const data = await form(route.request());
    const query = String(data.get("query"));
    calls.push({ query, key: String(data.get("key")) });
    if (query === "suede loafers" && calls.length === 2)
      return route.fulfill({
        status: 503,
        json: { error: "Request interrupted" },
      });
    if (query === "suede loafers" && calls.length === 3)
      return route.fulfill({
        status: 409,
        json: { error: "Search released", retryWithNewKey: true },
      });
    return route.fulfill({
      json: {
        id: coat.id,
        status: "done",
        offers: [query === "tan coat" ? coat : shoes],
        label: query,
      },
    });
  });
  await page.route("**/api/closet/outfits", (route) => {
    saves.push(route.request().postDataJSON());
    if (saves.length === 1)
      return route.fulfill({
        status: 503,
        json: { error: "Save interrupted" },
      });
    return route.fulfill({ json: { id: savedId } });
  });
  await page.goto("/builder?pin=" + shirt.id + "&budget=61");
  await page.getByRole("button", { name: "Use AI inspiration" }).click();
  await page.getByLabel("Describe the look").fill("Layered work outfit");
  await page.getByRole("button", { name: "Create shopping list" }).click();
  await page.getByLabel("Source for piece 1").selectOption(shirt.id);
  await expect(page.getByLabel("Search for piece 1")).toBeDisabled();
  await page
    .getByRole("button", {
      name: "Find missing pieces · up to 2 search credits",
    })
    .click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Request interrupted",
  );
  await page
    .getByRole("button", {
      name: "Find missing pieces · up to 1 search credit",
    })
    .click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Search released",
  );
  await page
    .getByRole("button", {
      name: "Find missing pieces · up to 1 search credit",
    })
    .click();
  await expect(page.getByText(/couldn’t find a complete set/)).toBeVisible();
  await page.getByLabel("Maximum budget").fill("65");
  await expect(page.getByRole("heading", { name: "$62.00 USD" })).toBeVisible();
  await expect(page.getByText("$3.00 left in your budget")).toBeVisible();
  await page.getByRole("button", { name: "Save outfit", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Save interrupted",
  );
  await page.getByRole("button", { name: "Save outfit", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "View saved outfit" }),
  ).toBeVisible();
  expect(calls.map((c) => c.query)).toEqual([
    "tan coat",
    "suede loafers",
    "suede loafers",
    "suede loafers",
  ]);
  expect(calls[1].key).toBe(calls[2].key);
  expect(calls[2].key).not.toBe(calls[3].key);
  expect(saves[1]).toEqual(saves[0]);
  expect(saves[0]).toMatchObject({
    market: "US",
    budgetCents: 6500,
    garmentIds: [shirt.id],
    offerIds: [coat.id, shoes.id],
  });
  await page.getByLabel("Search for piece 2").fill("blue blazer");
  await expect(
    page.getByRole("link", { name: "View saved outfit" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: "Find missing pieces · up to 1 search credit",
    }),
  ).toBeVisible();
});

test("reuse a saved outfit's pinned garments and retailer snapshots", async ({
  page,
}) => {
  const paid: string[] = [];
  page.on("request", (req) => {
    if (/\/api\/(shopping|styling)(\?|$)/.test(req.url())) paid.push(req.url());
  });
  await page.route("**/api/wardrobe", (route) =>
    route.fulfill({
      json: {
        garments: [shirt],
        collections: [
          {
            id: savedId,
            name: "My saved layers",
            market: "US",
            budget_cents: 6500,
          },
        ],
        pins: [{ collection_id: savedId, garment_id: shirt.id }],
        items: [{ collection_id: savedId, product_id: "product" }],
        products: [{ id: "product", offer_id: coat.id, payload: coat }],
      },
    }),
  );
  await page.goto("/builder?collection=" + savedId);
  await expect(page.getByLabel("Outfit name")).toHaveValue("My saved layers");
  await expect(page.getByLabel("Pinned outfit pieces")).toContainText(
    shirt.name,
  );
  await expect(page.getByRole("heading", { name: "$40.00 USD" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save as new outfit" }),
  ).toBeVisible();
  expect(paid).toEqual([]);
});

test("draft a manual outfit as a guest before starting a search", async ({
  page,
}) => {
  const paid: string[] = [];
  page.on("request", (req) => {
    if (/\/api\/(shopping|styling)(\?|$)/.test(req.url())) paid.push(req.url());
  });
  await page.route("**/api/closet", (route) =>
    route.fulfill({ status: 401, json: { error: "Sign in" } }),
  );
  await page.goto("/builder");
  await page.getByLabel("Piece I own").fill("My jeans");
  await page.getByRole("button", { name: "Pin piece" }).click();
  await expect(
    page.getByRole("link", { name: "Sign in to save outfit" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add missing piece" }).click();
  await page.getByLabel("Search for piece 1").fill("brown boots");
  await expect(page.getByText("1 pinned · 1 to shop")).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Find missing pieces · up to 1 search credit",
    }),
  ).toBeEnabled();
  expect(paid).toEqual([]);
});
