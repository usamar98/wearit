import { expect, test } from "@playwright/test";
import { seasonalLooks } from "../../src/lib/event-looks";

test("direct shopping keeps owned items out and splits the remaining budget to the cent", async ({ page }) => {
  const look = seasonalLooks.christmas;
  const calls: string[] = [];
  await page.route("**/api/closet", (route) =>
    route.fulfill({ status: 503, json: { error: "Account setup pending" } }),
  );
  await page.route(/\/api\/(?:shopping|styling|try-on)(?:[/?]|$)/, (route) => {
    calls.push(route.request().url());
    return route.abort();
  });
  await page.goto("/builder?look=" + look.id + "&budget=70.01");
  await page.getByRole("button", { name: "Men’s outfit", exact: true }).click();
  await page.getByLabel("Shopping country & currency").selectOption("GB");
  const panel = page.getByRole("region", { name: "Shop your missing pieces" });
  const [first, ...remaining] = look.outfits.men;
  await page.getByLabel("I own " + first.label, { exact: true }).check();
  await expect(panel.getByRole("link")).toHaveCount(remaining.length);
  let total = 0;
  for (const piece of remaining) {
    const link = panel.getByRole("link", { name: "Shop " + piece.label + " on Google Shopping" });
    const url = new URL((await link.getAttribute("href"))!);
    expect(url.origin).toBe("https://www.google.com");
    expect(url.searchParams.get("gl")).toBe("gb");
    expect(url.searchParams.get("udm")).toBe("28");
    const query = url.searchParams.get("q")!;
    expect(query.startsWith(piece.query + " up to GBP ")).toBe(true);
    total += Math.round(Number(query.split(" up to GBP ")[1]) * 100);
  }
  expect(total).toBe(7001);
  await page.getByLabel(/Maximum budget/).fill("0");
  await expect(panel.getByRole("link")).toHaveCount(0);
  for (const piece of remaining)
    await page.getByLabel("I own " + piece.label, { exact: true }).check();
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "£0.00 GBP" })).toBeVisible();
  expect(calls).toEqual([]);
});
