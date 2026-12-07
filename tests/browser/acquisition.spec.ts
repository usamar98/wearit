import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";

test("guest budget allocation excludes owned pieces and opens a priced search", async ({
  page,
}) => {
  const calls: string[] = [];
  page.on("request", (r) => {
    if (/\/api\/(shopping|styling|try-on|uploads)(?:\/|\?|$)/.test(r.url()))
      calls.push(r.url());
  });
  await page.goto("/outfit-budget-calculator");
  const tool = page.locator(".acquisition-widget");
  await tool.getByLabel("Maximum budget").fill("100.00");
  await tool.getByLabel("Shipping and tax reserve").fill("10.00");
  await tool.getByLabel("Own Jacket").check();
  await tool.getByRole("button", { name: "Calculate my budget" }).click();
  const result = tool.locator(".acquisition-result");
  await expect(result).toContainText("From your wardrobe · Jacket");
  await expect(result.locator("li")).toHaveCount(4);
  await result.getByRole("button", { name: "Shop Shoes" }).click();
  await expect(result.getByRole("searchbox")).toHaveValue(
    "Shoes up to USD 20.77",
  );
  expect(calls).toEqual([]);
});

test("retailer comparison accounts for shipping and handles an unknown cost", async ({
  page,
}) => {
  await page.goto("/clothing-price-comparison");
  const tool = page.locator(".acquisition-widget");
  const [a, b] = await tool.locator("fieldset").all();
  await a.getByLabel("Item price").fill("30");
  await a.getByLabel("Shipping").fill("5");
  await b.getByLabel("Item price").fill("32");
  await tool.getByRole("button", { name: "Compare delivered prices" }).click();
  await expect(tool.getByRole("status")).toContainText("Shipping needed");
  await b.getByLabel("Shipping").fill("0");
  await tool.getByRole("button", { name: "Compare delivered prices" }).click();
  await expect(tool.getByRole("status")).toContainText(
    "Offer 2 costs $3.00 less",
  );
});

test("screenshot example is usable locally and sends only the selected crop after consent", async ({
  page,
}) => {
  let posts = 0;
  let uploadedDigest = "";
  await page.route("**/api/shopping", async (route) => {
    if (route.request().method() === "POST") {
      posts++;
      const request = route.request();
      const form = await new Response(
        new Uint8Array(request.postDataBuffer()!),
        { headers: { "content-type": request.headers()["content-type"] } },
      ).formData();
      expect(form.get("consent")).toBe("yes");
      expect(form.get("mode")).toBe("image");
      uploadedDigest = createHash("sha256")
        .update(new Uint8Array(await (form.get("image") as File).arrayBuffer()))
        .digest("hex");
    }
    await route.fulfill({ status: 401, json: { error: "Sign in to search." } });
  });
  await page.goto("/find-outfits-from-screenshot");
  const tool = page.locator(".acquisition-widget");
  await tool.getByRole("button", { name: "Try a WearBrief example" }).click();
  const preview = tool.getByRole("img", {
    name: "Selected portion of the outfit screenshot",
  });
  await expect(preview).toBeVisible();
  const initial = await preview.getAttribute("src");
  await tool.getByLabel("Part of the screenshot").selectOption("bottom");
  await expect(preview).not.toHaveAttribute("src", initial!);
  await expect(preview).toBeVisible();
  expect(posts).toBe(0);
  const expectedDigest = await preview.evaluate(async (el) => {
    const bytes = await (
      await fetch((el as HTMLImageElement).src)
    ).arrayBuffer();
    return Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
      (b) => b.toString(16).padStart(2, "0"),
    ).join("");
  });
  await tool.getByRole("checkbox", { name: /permission/ }).check();
  await tool.getByRole("button", { name: /Search · 1 credit/ }).click();
  await expect(tool.getByRole("alert")).toContainText("Sign in");
  expect(posts).toBe(1);
  expect(uploadedDigest).toBe(expectedDigest);
});

test("seasonal plan carries preference, market and date into the paid stylist", async ({
  page,
}) => {
  await page.goto("/occasions/new-years-eve-outfits");
  const tool = page.locator(".acquisition-widget");
  await tool.getByLabel("Look preference").selectOption("1");
  await tool.getByLabel("Event date").fill("2026-12-31");
  await tool.getByLabel("Shopping country").selectOption("GB");
  await tool.getByRole("button", { name: "Build my outfit plan" }).click();
  await expect(tool.locator(".acquisition-result")).toContainText(
    "Dinner jacket",
  );
  await tool.getByRole("button", { name: "Customize with AI" }).click();
  const form = tool.locator(".acquisition-next");
  await expect(
    form.getByRole("combobox", { name: "Event", exact: true }),
  ).toHaveValue("New Year's Eve");
  await expect(form.getByLabel("Event date")).toHaveValue("2026-12-31");
  await expect(form.getByLabel("Shopping country")).toHaveValue("GB");
});

test("designer and public fitting tools provide guest value before calling providers", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (/\/api\/(shopping|styling|try-on|uploads)(?:\/|\?|$)/.test(r.url()))
      requests.push(r.url());
  });
  await page.goto("/designer-alternatives");
  let tool = page.locator(".acquisition-widget");
  await tool
    .getByRole("combobox", { name: "Item", exact: true })
    .selectOption("Bag");
  await tool.getByRole("button", { name: "Build my search" }).click();
  await expect(tool.getByRole("searchbox")).toHaveValue(
    /structured top handle leather bag up to USD 100.00/,
  );
  await page.goto("/virtual-try-on");
  tool = page.locator(".acquisition-widget");
  await expect(tool.getByRole("slider")).toBeVisible();
  await tool.getByRole("slider").fill("70");
  await tool
    .getByLabel("Select garment")
    .setInputFiles("public/editorial/winter-edit.webp");
  await expect(
    tool.getByAltText("Selected garment", { exact: true }),
  ).toBeVisible();
  expect(requests).toEqual([]);
});

test("public outfit edits and AI tools each generate a local plan in their own page", async ({
  page,
}) => {
  const paths = [
    "/ai-outfit-generator",
    "/ai-fashion-stylist",
    "/outfits/under-100",
    "/outfits/under-150",
    "/styles/old-money",
    "/styles/streetwear",
    "/occasions/christmas-party-outfits",
    "/occasions/office-holiday-party-outfits",
    "/occasions/christmas-dinner-outfits",
    "/occasions/winter-wedding-guest-outfits",
  ];
  const requests: string[] = [];
  page.on("request", (r) => {
    if (/\/api\/(shopping|styling|try-on|uploads)(?:\/|\?|$)/.test(r.url()))
      requests.push(r.url());
  });
  for (const path of paths) {
    await page.goto(path);
    const tool = page.locator(".acquisition-widget");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await tool.getByRole("button", { name: "Build my outfit plan" }).click();
    await expect(tool.locator(".acquisition-result li")).toHaveCount(3);
    await expect(
      tool.getByRole("link", { name: "Download plan" }),
    ).toHaveAttribute("download", "wearbrief-outfit-plan.txt");
    expect(
      await page.evaluate(
        () => document.body.scrollWidth <= window.innerWidth + 1,
      ),
      path + " width",
    ).toBe(true);
  }
  expect(requests).toEqual([]);
});

test("garment finder prepares a local file without contacting a search provider", async ({
  page,
}) => {
  let requests = 0;
  page.on("request", (r) => {
    if (r.url().includes("/api/shopping")) requests++;
  });
  await page.goto("/find-clothes-from-picture");
  const tool = page.locator(".acquisition-widget");
  await tool
    .getByLabel("Garment photo")
    .setInputFiles("public/editorial/off-duty.webp");
  await expect(
    tool.getByAltText("Your garment image prepared for visual search"),
  ).toBeVisible();
  expect(requests).toBe(0);
});

test("FASHN’s official demonstration loads YouTube only on explicit request", async ({
  page,
}) => {
  const embed = "https://www.youtube-nocookie.com/embed/HO8eqNIp4bk";
  const remote: string[] = [];
  page.on("request", (request) => {
    if (
      /(^|\.)(?:youtube(?:-nocookie)?\.com|ytimg\.com|googlevideo\.com)$/.test(
        new URL(request.url()).hostname,
      )
    )
      remote.push(request.url());
  });
  await page.goto("/virtual-try-on");
  const show = page.getByRole("button", {
    name: "Load FASHN’s video from YouTube",
  });
  await show.scrollIntoViewIfNeeded();
  await expect(
    page.getByRole("link", { name: "Read the illustrated FASHN walkthrough" }),
  ).toHaveAttribute("href", /^https:\/\/help\.fashn\.ai\//);
  const frame = page.locator(
    'iframe[title="FASHN Agent virtual try-on demonstration"]',
  );
  await expect(frame).toHaveCount(0);
  expect(remote).toEqual([]);
  await page.route(embed, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<!doctype html><title>Provider embed transport fixture</title>",
    }),
  );
  await show.click();
  await expect(frame).toBeVisible();
  await expect(frame).toHaveAttribute("src", embed);
  await expect(frame).toHaveAttribute(
    "referrerpolicy",
    "strict-origin-when-cross-origin",
  );
  await expect.poll(() => remote).toEqual([embed]);
  await page.goto("/try-on");
  await expect(show).toHaveCount(0);
  await expect(frame).toHaveCount(0);
});
