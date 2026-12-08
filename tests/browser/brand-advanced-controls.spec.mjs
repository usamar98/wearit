import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

test("studio validates script length, preserves retry keys, limits outfit pieces and switches media tools", async ({ page }) => {
  test.setTimeout(100000);
  const fixture = await startMerchantFixture();
  try {
    const login = await page.request.post(fixture.origin + "/auth/login", {
      form: { email: fixture.email, password: fixture.password, next: "/brands/dashboard" }, maxRedirects: 0,
    });
    expect(login.status()).toBe(303);
    const api = fixture.origin + "/api/brands/workspace";
    const created = await page.request.post(api, { data: { action: "create", name: "Fashion studio" } });
    expect(created.ok()).toBe(true);
    const workspace = (await created.json()).id;
    const visit = (path) => page.goto(fixture.origin + "/brands/studio/" + path + "?workspace=" + workspace, { waitUntil: "domcontentloaded" });
    const select = (name) => page.getByRole("combobox", { name, exact: true });
    const sent = [];
    let pastJob;
    await page.route(url => url.pathname === "/api/brands/generate", async route => {
      if (route.request().method() === "GET") {
        const key = new URL(route.request().url()).searchParams.get("model");
        await route.fulfill({ json: {
          jobs: key === "talking-ad" && pastJob ? [pastJob] : [],
          quotes: [{ key, enabled: true, credits: 4, estimatedUsd: .2, premium: true }],
        } });
        return;
      }
      sent.push(route.request().postDataJSON());
      await route.fulfill({ status: 503, json: { error: "The request could not be confirmed." } });
    });
    await visit("brand-models");
    await expect(page.getByLabel("Model name")).toBeVisible();
    await expect(select("Product")).toHaveCount(0);

    const files = await readFile("public/editorial/holiday-party.webp");
    const products = [];
    for (const name of ["Canvas jacket", "Blue shirt", "Trousers", "Scarf", "Hat"]) {
      const upload = await page.request.post(fixture.origin + "/api/brands/assets?workspace=" + workspace, {
        multipart: { kind: "product", name, permission: "yes", file: { name: "reference.webp", mimeType: "image/webp", buffer: files } },
      });
      expect(upload.status()).toBe(201);
      const product = { id: randomUUID(), name, asset_id: (await upload.json()).id };
      const save = await page.request.post(api, { data: { action: "product", workspace, id: product.id, data: { name, asset_id: product.asset_id } } });
      expect(save.ok()).toBe(true);
      products.push(product);
    }
    const primary = products[0];
    await visit("talking-ads");
    await select("Product").selectOption(primary.id);
    const script = page.getByLabel("Spoken script");
    const generate = page.getByRole("button", { name: "Generate talking ad" });
    await script.fill(Array(25).fill("word").join(" "));
    await expect(generate).toBeDisabled();
    await expect(page.getByText("25 / 24 words", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "Style the look" }).click();
    await expect(script).toHaveValue(/Canvas jacket/);
    await page.getByRole("checkbox", { name: /likeness/ }).check();
    await page.getByRole("checkbox", { name: /Generate one output/ }).check();
    await generate.click();
    await expect(page.getByRole("alert").filter({ hasText: "The request could not be confirmed." })).toBeVisible();
    await generate.click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[0]).toMatchObject({
      model: "talking-ad", workspaceId: workspace, productId: primary.id, sourceAssetId: primary.asset_id,
      script: await script.inputValue(), confirmVideo: true, confirmPremium: true, confirmCredits: 4,
    });
    expect(sent[0].requestKey).toBe(sent[1].requestKey);
    pastJob = { id: randomUUID(), title: "Jacket ad", modelKey: "talking-ad", model: "Talking ad",
      state: "completed", script: sent[0].script, createdAt: new Date().toISOString(), sourceId: primary.asset_id, assetId: null, video: true };
    await page.reload({ waitUntil: "domcontentloaded" });
    const review = page.getByRole("region", { name: "Studio output" });
    await expect(review.getByRole("heading", { name: "Submitted script" })).toBeVisible();
    await expect(review.getByText(sent[0].script, { exact: true })).toBeVisible();

    await visit("outfit-photos");
    await select("Primary product").selectOption(primary.id);
    for (const item of products.slice(1, 4)) await page.getByLabel(item.name, { exact: true }).check();
    await expect(page.getByLabel("Hat", { exact: true })).toBeDisabled();
    await page.getByLabel("Blue shirt", { exact: true }).uncheck();
    await expect(page.getByLabel("Hat", { exact: true })).toBeEnabled();

    await visit("media-tools");
    await select("Product").selectOption(primary.id);
    await expect(select("Output aspect ratio").locator("option")).toHaveCount(3);
    const tabs = page.getByRole("navigation", { name: "Media editing tools" });
    await tabs.getByRole("link", { name: "Transfer motion" }).click();
    await expect(select("Reference video")).toBeVisible();
    await expect(select("Product")).toHaveValue(primary.id);
    await page.getByText("Upload a motion reference").click();
    await expect(page.getByLabel("Motion reference file")).toBeVisible();
    await tabs.getByRole("link", { name: "Upscale video" }).click();
    await expect(select("Approved product video")).toBeVisible();
    await expect(page.getByRole("button", { name: "Upscale video" })).toBeDisabled();
    await expect(page.getByRole("link", { name: "Open video studio" })).toBeVisible();
    expect(fixture.errors).toEqual([]);
  } finally {
    await fixture.close();
  }
});
