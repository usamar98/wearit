import { expect, test } from "@playwright/test";

test("a shopper opts into an outfit target, requests a priced check and dismisses its alert", async ({
  page,
}) => {
  const collectionId = "00250000-0000-4000-8000-000000000001";
  const piece = {
    id: "00250000-0000-4000-8000-000000000002",
    title: "Cotton shirt",
    merchant: "Clothing Store",
    market: "US",
    priceCents: 5000,
    checkedAt: "2026-01-01T10:00:00Z",
    refreshOfferId: null,
  };
  let targetCents: number | null = null;
  let unread = false;
  let checks = 0;
  await page.route("**/api/wardrobe", (route) =>
    route.fulfill({
      json: {
        collections: [{ id: collectionId, name: "Office look" }],
        items: [
          {
            id: "item",
            collection_id: collectionId,
            product_id: piece.id,
            result_id: null,
          },
        ],
        products: [{ id: piece.id, payload: { ...piece, currency: "USD" } }],
        garments: [],
        pins: [],
        results: [],
        shares: [],
      },
    }),
  );
  await page.route("**/api/watches*", (route) => {
    if (route.request().method() === "POST") {
      const mutation = route.request().postDataJSON();
      if (mutation.action === "watch") targetCents = mutation.targetCents;
      if (mutation.action === "dismiss") unread = false;
      if (mutation.action === "stop") targetCents = null;
      return route.fulfill({ json: { ok: true } });
    }
    if (new URL(route.request().url()).searchParams.has("collectionId"))
      return route.fulfill({
        json: { reason: null, currency: "USD", targetCents, pieces: [piece] },
      });
    return route.fulfill({
      json: {
        alerts: unread
          ? [
              {
                id: "price-alert",
                collectionId,
                name: "Office look",
                targetCents,
                totalCents: 4000,
                currency: "USD",
                createdAt: piece.checkedAt,
              },
            ]
          : [],
      },
    });
  });
  await page.route("**/api/shopping", (route) => {
    checks++;
    piece.priceCents = 4000;
    piece.checkedAt = "2026-01-02T10:00:00Z";
    unread = true;
    return route.fulfill({
      json: {
        id: "shopping-search",
        status: "done",
        label: piece.title,
        offers: [],
      },
    });
  });
  await page.goto("/saved");
  await page.getByText("Watch outfit price", { exact: true }).click();
  await page.getByLabel("Outfit target (USD)").fill("40");
  await page.getByRole("button", { name: "Watch this outfit" }).click();
  const check = page.getByRole("button", {
    name: /Check price.*1 search credit/,
  });
  await expect(check).toBeEnabled();
  expect(checks).toBe(0);
  await check.click();
  await expect(
    page.getByText("Received a newer quote for this listing."),
  ).toBeVisible();
  expect(checks).toBe(1);
  const inbox = page.getByRole("region", { name: "Outfit price alerts" });
  await expect(inbox).toContainText("Office look reached $40.00");
  await inbox.getByRole("button", { name: "Dismiss" }).click();
  await expect(inbox).toHaveCount(0);
  await page.getByRole("button", { name: "Stop watching" }).click();
  await expect(
    page.getByRole("button", { name: "Watch this outfit" }),
  ).toBeEnabled();
});
