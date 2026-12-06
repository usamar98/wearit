import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { ClosetGarment } from "../../src/lib/closet/types";

test("add an owned garment and take its pin into Complete My Look", async ({
  page,
}) => {
  const garments: ClosetGarment[] = [];
  await page.route("**/api/closet", async (route) => {
    const req = route.request();
    if (req.method() === "GET") return route.fulfill({ json: { garments } });
    expect(req.method()).toBe("POST");
    const form = await new Response(req.postData(), {
      headers: { "Content-Type": req.headers()["content-type"] },
    }).formData();
    expect(form.get("name")).toBe("My linen trousers");
    expect(form.get("category")).toBe("bottoms");
    expect(form.has("photo")).toBe(false);
    const garment: ClosetGarment = {
      id: String(form.get("id")),
      name: "My linen trousers",
      category: "bottoms",
      photoId: null,
    };
    expect(garment.id).toMatch(/^[a-f0-9-]{36}$/);
    garments.push(garment);
    return route.fulfill({ json: { garment } });
  });
  await page.goto("/closet");
  await page.getByLabel("Garment name").fill("My linen trousers");
  await page
    .getByRole("combobox", { name: "Category", exact: true })
    .selectOption("bottoms");
  await page.getByRole("button", { name: "Add to closet" }).click();
  const tile = page
    .getByRole("article")
    .filter({ hasText: "My linen trousers" });
  await tile.getByRole("button", { name: "Pin to look" }).click();
  await expect(tile.getByRole("button", { name: "Pinned" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const open = page.getByRole("link", { name: /Complete my look \(1\)/i });
  await expect(open).toHaveAttribute("href", "/builder?pins=" + garments[0].id);
  await open.click();
  await expect(
    page.getByRole("button", { name: "Unpin My linen trousers" }),
  ).toBeVisible();
});

test("a saved outfit charges reported delivery and converts a purchased item into a zero-cost pin", async ({
  page,
}) => {
  const collectionId = randomUUID(),
    productId = randomUUID(),
    itemId = randomUUID();
  const jacket: ClosetGarment = {
    id: randomUUID(),
    name: "My linen jacket",
    category: "tops",
    photoId: null,
  };
  const sneakers: ClosetGarment = {
    id: randomUUID(),
    name: "Leather sneakers",
    category: "shoes",
    photoId: null,
  };
  let markedOwned = false;
  await page.route("**/api/watches", (route) =>
    route.fulfill({ json: { alerts: [] } }),
  );
  await page.route("**/api/wardrobe", (route) => {
    const garments = markedOwned ? [jacket, sneakers] : [jacket];
    return route.fulfill({
      json: {
        garments,
        pins: garments.map((g) => ({
          collection_id: collectionId,
          garment_id: g.id,
        })),
        collections: [
          {
            id: collectionId,
            name: "Sunday lunch",
            market: "US",
            budget_cents: 6000,
          },
        ],
        products: [
          {
            id: productId,
            payload: {
              title: sneakers.name,
              merchant: "Test retailer",
              category: "shoes",
              currency: "USD",
              priceCents: 5000,
              shippingCents: 400,
              totalCents: 5400,
            },
          },
        ],
        items: markedOwned
          ? []
          : [
              {
                id: itemId,
                collection_id: collectionId,
                product_id: productId,
                result_id: null,
              },
            ],
        shares: [],
        results: [],
      },
    });
  });
  await page.route("**/api/closet/outfits", (route) => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({
      action: "markOwned",
      collectionId,
      productId,
    });
    markedOwned = true;
    return route.fulfill({ json: { id: collectionId } });
  });
  await page.goto("/saved?collection=" + collectionId);
  const total = page.locator("p").filter({ hasText: "Reported product total" });
  await expect(total).toContainText("$54.00");
  await expect(page.getByText(/Shopping budget/)).toContainText("$60.00");
  await expect(
    page.getByRole("article").filter({ hasText: jacket.name }),
  ).toContainText("Owned · $0.00 toward budget");
  await expect(page.getByLabel("Add a saved product")).toHaveCount(0);
  await page.getByRole("button", { name: "I own this now" }).click();
  await expect(total).toContainText("$0.00");
  await expect(
    page.getByRole("article").filter({ hasText: sneakers.name }),
  ).toContainText("Owned · $0.00 toward budget");
  await expect(
    page.getByRole("button", { name: "I own this now" }),
  ).toHaveCount(0);
});
