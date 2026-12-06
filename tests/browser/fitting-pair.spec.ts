import { expect, test } from "@playwright/test";

test("two garments reuse one portrait and a retry only starts the outstanding fitting", async ({
  page,
}) => {
  const saved = [
    "11111111-1111-4111-8111-111111111111",
    "22222222-2222-4222-8222-222222222222",
  ];
  const products = saved.map((offer_id, i) => ({
    offer_id,
    payload: {
      title: i ? "Blue shirt" : "White shirt",
      merchant: "Local shop",
      category: "tops",
      image: "/editorial/winter-edit.webp",
      priceCents: 3000 + i * 500,
      currency: "USD",
      url: "https://retailer.com/shirt-" + i,
    },
  }));
  const jobs: { id: string; portraitId: string; offerId: string }[] = [];
  let uploads = 0;
  await page.route("**/api/wardrobe*", (route) => {
    const id = new URL(route.request().url()).searchParams.get("offer");
    return route.fulfill({
      json: id
        ? { product: products.find((p) => p.offer_id === id)?.payload }
        : { products },
    });
  });
  await page.route("**/api/uploads", (route) => {
    expect(route.request().headers()["x-image-purpose"]).toBe("portrait");
    uploads++;
    return route.fulfill({
      json: { id: "33333333-3333-4333-8333-333333333333" },
    });
  });
  await page.route("**/api/try-on", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { jobs: [] } });
    jobs.push(route.request().postDataJSON());
    return jobs.length === 2
      ? route.fulfill({ status: 503, json: { error: "Try again shortly." } })
      : route.fulfill({ json: { id: jobs.at(-1)!.id } });
  });
  await page.route("**/api/try-on/*", (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.has("media"))
      return route.fulfill({
        path: "public/editorial/winter-edit.webp",
        contentType: "image/webp",
      });
    return route.fulfill({
      json: {
        status: "completed",
        offerId: jobs.find((p) => url.pathname.endsWith(p.id))?.offerId,
      },
    });
  });
  await page.goto("/try-on/compare");
  await page
    .getByLabel("Your portrait for both fittings")
    .setInputFiles("public/editorial/fitting-before.webp");
  const selectors = page.getByLabel("Saved garment");
  await selectors.nth(0).selectOption(saved[0]);
  await selectors.nth(1).selectOption(saved[1]);
  await expect(
    page.getByRole("button", { name: /Generate both/ }),
  ).toBeDisabled();
  expect(jobs).toHaveLength(0);
  expect(uploads).toBe(0);
  await page.getByRole("checkbox", { name: /permission/ }).check();
  await page.getByRole("button", { name: /Generate both/ }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Try again shortly.",
  );
  await page.getByRole("button", { name: /Start remaining fitting/ }).click();
  await expect(page.getByAltText("Second fitting result")).toBeVisible();
  await expect(page.getByText("Local shop · $35.00")).toBeVisible();
  expect(uploads).toBe(1);
  expect(jobs).toHaveLength(3);
  expect(jobs[1]).toEqual(jobs[2]);
  expect(jobs[0].id).not.toBe(jobs[1].id);
  expect(jobs[0].portraitId).toBe(jobs[1].portraitId);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
});
