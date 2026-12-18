import { test, expect } from "@playwright/test";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";

// The fixture simulates the selected mailbox locally. No real login or provider calls.
const owner = process.env.WEARBRIEF_FIXTURE_OWNER;
const photo = "public/editorial/holiday-party.webp";
test.setTimeout(120_000);
async function login(page, f) {
  await page.goto(f.origin + "/login?next=/account");
  await page.getByLabel("Email address").fill(f.email);
  await page.getByLabel("Password", { exact: true }).fill(f.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(f.origin + "/account");
}
const post = (page, origin, data) =>
  page.request.post(origin + "/api/outfits/testing", {
    headers: { origin },
    data,
  });
test("a verified Google account outside the allowlist cannot enable testing", async ({
  page,
}) => {
  const f = await startMerchantFixture({
    outfit: "discovery",
    testOwnerEmail: "other@example.test",
  });
  try {
    const input = { action: "switch", enabled: true };
    expect((await post(page, f.origin, input)).status()).toBe(401);
    await login(page, f);
    await expect(page.getByRole("switch")).toHaveCount(0);
    expect((await post(page, f.origin, input)).status()).toBe(403);
    expect((await post(page, f.origin, { action: "sample" })).status()).toBe(
      403,
    );
    const response = await page.request.post(f.origin + "/api/outfits/plan", {
      headers: { origin: f.origin },
      multipart: { testing: "1" },
    });
    expect(response.status()).toBe(403);
    await page.goto(f.origin + "/create?start=photo");
    await expect(
      page.getByText(/Your reference stays in this tab/),
    ).toBeVisible();
    expect(f.errors).toEqual([]);
  } finally {
    await f.close();
  }
});

test("a private catalog pass uses server-verified garments and cannot become a purchase", async ({
  page,
}) => {
  test.skip(!owner, "Set WEARBRIEF_FIXTURE_OWNER to run the local owner test.");
  const f = await startMerchantFixture({ outfit: true, testOwnerEmail: owner });
  const { origin, db } = f;
  try {
    await login(page, f);
    expect(
      (await post(page, origin, { action: "switch", enabled: true })).ok(),
    ).toBe(true);
    await page.route("https://catalog.fixture.com/**", (route) =>
      route.fulfill({ path: photo, contentType: "image/webp" }),
    );
    await page.goto(origin + "/create");
    const button = (name) => page.getByRole("button", { name, exact: true });
    for (const piece of ["Shoes", "Bag", "Jewelry"])
      await button(piece).click();
    await page.getByLabel("Clothing size").fill("M");
    await button("Find my outfit").click();
    await expect(button("Open free Look Pass")).toBeVisible();
    await expect(
      page.getByText(/\$7 Look Pass|Get Look Pass · \$7/),
    ).toHaveCount(0);
    await button("Open free Look Pass").click();
    await expect(page.getByText(/Merchant outfits/)).toBeVisible();
    const id = new URL(page.url()).searchParams.get("testPass");
    const reply = await page.request.get(
      origin + "/api/outfits/pass?testing=1&id=" + id,
    );
    const result = await reply.json();
    expect(result.status).toBe("testing");
    expect(result.sample).toBe(false);
    expect(result.looks).toHaveLength(3);
    const draft = result.looks[0];
    draft.pieces[0].item.cents = 1;
    expect((await post(page, origin, { action: "pass", draft })).status()).toBe(
      409,
    );
    expect(
      (await page.request.get(origin + "/api/outfits/pass?id=" + id)).status(),
    ).toBe(404);
    expect((await db.query("select * from outfit_passes")).rows).toHaveLength(
      0,
    );
    await page.goto(origin + "/account");
    await button("Sign out").click();
    await expect(page).toHaveURL(origin + "/");
    expect(
      (await page.context().cookies()).some(
        (c) => c.name === "wb_outfit_testing",
      ),
    ).toBe(false);
    expect(f.errors).toEqual([]);
  } finally {
    await f.close();
  }
});

test("admin mode works with public features disabled and no Stripe, and stops at $50 under concurrency", async ({
  page,
}, info) => {
  test.skip(
    !owner,
    "Set WEARBRIEF_FIXTURE_OWNER to the configured mailbox to run the local owner test.",
  );
  const f = await startMerchantFixture({
    outfit: "discovery",
    testOwnerEmail: owner,
  });
  const { origin, db } = f;
  const main = page.getByRole("main");
  const button = (name) => main.getByRole("button", { name, exact: true });
  const toggle = page.getByRole("switch", { name: "Admin testing mode" });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  try {
    await login(page, f);
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    expect((await post(page, origin, { action: "sample" })).status()).toBe(403);
    const cross = await page.request.post(origin + "/api/outfits/testing", {
      headers: { origin: "https://example.com" },
      data: { action: "switch", enabled: true },
    });
    expect(cross.status()).toBe(403);
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await expect(main.getByText("$50.00 left today")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath("testing-panel.png"),
      fullPage: true,
    });
    await main.getByRole("link", { name: "Analyze a photo" }).click();
    await page.locator('input[type="file"]').setInputFiles(photo);
    await expect(
      page.getByAltText("Your private outfit reference"),
    ).toBeVisible();
    await page.getByRole("checkbox", { name: /permission/ }).check();
    await button("Analyze my outfit").click();
    await expect(main.getByText("Velvet dress", { exact: true })).toBeVisible();
    await button("Find store matches").click();
    await expect(
      main.getByText("Green silk dress", { exact: true }),
    ).toBeVisible({ timeout: 15_000 });
    await button("Save look").click();
    await expect(
      main.getByText(/Saved to your private test library/),
    ).toBeVisible();
    await button("Open sample Look Pass").click();
    await expect(main.getByText(/Sample outfits and prices/)).toBeVisible();
    const id = new URL(page.url()).searchParams.get("testPass");
    expect(id).toBeTruthy();
    expect(
      (
        await page.request.post(origin + "/api/outfits/pass", {
          headers: { origin },
          data: {},
        })
      ).status(),
    ).toBe(409);
    const submit = async () => {
      await page.getByLabel("Your portrait").setInputFiles(photo);
      await page.getByRole("checkbox", { name: /I agree/ }).check();
      await button("Use one preview").click();
    };
    await submit();
    await expect(main.getByRole("status")).toContainText("preview failed", {
      timeout: 12_000,
    });
    await submit();
    await expect(main.getByAltText("Your AI garment preview")).toBeVisible({
      timeout: 12_000,
    });
    await page.reload();
    await button("View preview").click();
    await expect(main.getByAltText("Your AI garment preview")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.goto(origin + "/saved");
    await expect(main.getByText(/Open test pass/)).toBeVisible();
    const state = async () =>
      (
        await db.query(
          "select value from app_settings where key like 'outfit_testing:%'",
        )
      ).rows[0].value;
    const before = await state();
    expect(before.usage.photo.calls).toBe(1);
    expect(before.usage.shop.calls).toBe(1);
    expect(before.usage.fitting).toEqual({
      errors: 1,
      calls: 2,
      micros: 150000,
    });
    expect(JSON.stringify(before)).not.toContain("base64");
    expect((await db.query("select * from outfit_passes")).rows).toHaveLength(
      0,
    );
    expect((await db.query("select * from outfit_meter")).rows).toHaveLength(0);
    expect((await db.query("select * from outfit_saves")).rows).toHaveLength(0);
    await db.exec(
      "update app_settings set value=jsonb_set(value,'{usage,photo,micros}','49650000') where key like 'outfit_testing:%'",
    );
    const upload = {
      name: "outfit.webp",
      mimeType: "image/webp",
      buffer: await readFile(photo),
    };
    const analyze = () =>
      page.request.post(origin + "/api/outfits/plan", {
        headers: { origin },
        multipart: {
          testing: "1",
          draft: JSON.stringify(before.saves[0]),
          photo: upload,
          consent: "yes",
        },
      });
    const results = await Promise.all([analyze(), analyze(), analyze()]);
    expect(results.map((r) => r.status()).sort()).toEqual([200, 429, 429]);
    expect((await state()).usage.photo.micros).toBe(49750000);
    const rejected = await page.request.post(origin + "/api/outfits/preview", {
      headers: { origin },
      multipart: {
        testing: "1",
        pass: id,
        id: randomUUID(),
        look: "0",
        piece: "0",
        photo: upload,
        consent: "yes",
      },
    });
    expect(rejected.status()).toBe(429);
    expect((await state()).passes[0].previews).toHaveLength(1);
    await page.goto(origin + "/account");
    await expect(main.getByText("$0.00 left today")).toBeVisible();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(
      (
        await page.request.get(origin + "/api/outfits/pass?testing=1&id=" + id)
      ).status(),
    ).toBe(403);
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    expect((await analyze()).status()).toBe(429);
    await db.exec(
      "update app_settings set value=jsonb_set(value,'{day}','\"2020-01-01\"') where key like 'outfit_testing:%'",
    );
    expect((await analyze()).ok()).toBe(true);
    expect((await state()).usage.fitting.micros).toBe(0);
    expect(f.errors).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await f.close();
  }
});
