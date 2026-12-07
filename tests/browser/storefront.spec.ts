import { expect, test } from "@playwright/test";

test("browse an event look, inspect its pieces and start a search", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "One product photo. An entire campaign.",
  );
  await expect(page.getByRole("heading", { name: /Outfit ideas for your next event/i, level: 2 })).toBeVisible();
  const carousel = page.getByRole("region", { name: "Event outfit inspiration" });
  await carousel.getByRole("button", { name: "Next editorial look" }).click();
  await carousel.getByRole("button", { name: "Previous editorial look" }).click();
  const caption = carousel.getByRole("button", { name: /See styling notes for/ });
  const lookName = (await caption.innerText()).trim();
  const photoAlt = await carousel.getByRole("group").getByRole("img").getAttribute("alt");
  await caption.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveAccessibleName(lookName);
  await expect(dialog.getByRole("img")).toHaveAccessibleName(photoAlt!);
  const first = dialog.getByRole("link").first();
  const query = await first.textContent();
  await first.click();
  await expect(page.getByRole("searchbox")).toHaveValue(query!);
  await page.getByRole("button", { name: "Product link", exact: true }).click();
  await page
    .getByLabel("Retailer product URL")
    .fill("https://example.com/garment");
  await page.getByRole("button", { name: "Check product link" }).click();
  await expect(
    page.getByText(/Add a screenshot of the garment from example.com/),
  ).toBeVisible();
  await expect(page.getByLabel(/I have permission/)).not.toBeChecked();
});

test("compare a fitting example and validate incomplete inputs", async ({
  page,
}) => {
  await page.goto("/try-on");
  const slider = page.getByRole("slider");
  await slider.focus();
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("51");
  await page.getByRole("button", { name: /Generate fitting/ }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /Choose a portrait and a garment/ }),
  ).toBeVisible();
});

test("browse pricing, seasonal guides, and compact navigation", async ({
  page,
}, info) => {
  await page.goto("/");
  if (info.project.name === "mobile") {
    await page.getByRole("banner").getByLabel("Open menu", { exact: true }).click();
    await page
      .getByRole("navigation", { name: "More navigation" })
      .getByRole("link", { name: "Business pricing", exact: true })
      .click();
  } else {
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "Business pricing", exact: true })
      .click();
  }
  await expect(page).toHaveURL(/\/brands\/pricing$/);
  await expect(page.getByRole("heading", { name: "Lifetime access", exact: true })).toBeVisible();
  await page.goto("/");
  const personal = page.getByRole("region", { name: "Personal WearBrief" });
  await personal.locator("summary").filter({ hasText: "Fitting room, shopping guides & personal plans" }).click();
  await personal.getByRole("link", { name: "Compare plans", exact: true }).click();
  await expect(page).toHaveURL(/\/pricing$/);
  await expect(
    page.getByRole("heading", { name: "Style Pass", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Choose Basic" }),
  ).toHaveAttribute("href", "/billing?plan=basic");
  for (const route of [
    "/",
    "/pricing",
    "/discover",
    "/builder",
    "/stylist",
    "/saved",
    "/signup",
    "/occasions/christmas-party-outfits",
  ]) {
    expect((await page.goto(route))?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      route + " fits viewport",
    ).toBe(true);
  }
  const legacy = await page.request.get("/christmas-party-outfits", {
    maxRedirects: 0,
  });
  expect(legacy.status()).toBe(308);
  expect(legacy.headers().location).toMatch(
    /\/occasions\/christmas-party-outfits$/,
  );
  await expect(
    page.getByRole("heading", { name: "Christmas party outfits", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Style my Christmas party", exact: true })
    .click();
  await expect(page).toHaveURL(/stylist\?occasion=Christmas/);
  await expect(
    page.getByRole("combobox", { name: "Event", exact: true }),
  ).toHaveValue("Christmas Party");
});

test("private routes and reconciliation guard access", async ({ request }) => {
  for (const path of [
    "/api/account/credits",
    "/api/shopping",
    "/api/uploads",
    "/api/try-on",
    "/api/wardrobe",
    "/api/closet",
    "/api/watches",
  ]) {
    const result = await request.get(path);
    expect([401, 503], path).toContain(result.status());
    expect(result.headers()["x-robots-tag"]).toContain("noindex");
  }
  for (const path of ["/api/shopping/reconcile", "/api/try-on/reconcile"]) {
    expect((await request.get(path)).status(), path).toBe(401);
  }
});
