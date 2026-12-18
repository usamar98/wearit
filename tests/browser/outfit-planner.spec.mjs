import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";
import { alice } from "../platform-fixture.mjs";
import Stripe from "stripe";
const photo = "public/editorial/holiday-party.webp";
test.setTimeout(120000);
test("a DataForSEO task can return a direct retailer link without claiming stock or selling a pass", async ({
  page,
}) => {
  const f = await startMerchantFixture({ outfit: "discovery" });
  try {
    await page.goto(f.origin + "/create");
    const main = page.getByRole("main");
    for (const name of ["Shoes", "Bag", "Jewelry"])
      await main.getByRole("button", { name, exact: true }).click();
    await main.getByRole("button", { name: "Find my outfit" }).click();
    await expect(
      main.getByRole("link", { name: "Check listing" }),
    ).toHaveAttribute("href", "https://catalog.fixture.com/dress", {
      timeout: 14000,
    });
    await expect(
      main.getByText("Green silk dress", { exact: true }),
    ).toBeVisible();
    await expect(main.getByText(/Check size and stock/)).toBeVisible();
    await expect(main.getByText(/Compare looks/)).toHaveCount(0);
    expect(f.errors).toEqual([]);
  } finally {
    await f.close();
  }
});
test("a guest can edit an example, keep pieces, reuse a saved look and take a calculator budget into Create", async ({
  page,
}, info) => {
  const f = await startMerchantFixture();
  const main = page.getByRole("main");
  const button = (name) => main.getByRole("button", { name, exact: true });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(f.origin + "/personal");
    await expect(
      page.getByRole("heading", { name: /Get the look/ }),
    ).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: info.outputPath("home.png") });
    for (let i = 0; i < 4; i++) {
      await expect(main.locator(".wb-stack")).toBeVisible();
      expect(
        await main.evaluate((el) => {
          const title = el.querySelector(".wb-caption").getBoundingClientRect(),
            stack = el.querySelector(".wb-stack").getBoundingClientRect();
          return (
            title.left > stack.right &&
            document.documentElement.scrollWidth <= innerWidth
          );
        }),
      ).toBe(true);
      await button("Next outfit").click();
    }
    await main
      .getByRole("link", { name: "Explore the Dinner date sample" })
      .click();
    await expect(main.getByText("$8 left", { exact: true })).toBeVisible();
    await button("Owned").click();
    await expect(main.getByText("$38 over budget")).toBeVisible();
    await button("Apply cheaper swaps").click();
    await expect(main.getByText("$10 left", { exact: true })).toBeVisible();
    await button("I own this").nth(2).click();
    await button("Save look").click();
    await expect(main.getByRole("status")).toContainText(
      "Saved on this device",
    );
    const download = page.waitForEvent("download");
    await button("Download list").click();
    const text = await readFile(await (await download).path(), "utf8");
    expect(text).toContain("Burgundy wrap dress");
    expect(text).not.toContain("Champagne clutch");
    await main.getByRole("link", { name: /Saved looks/ }).click();
    await button("My clothes").click();
    await expect(main.getByText("Champagne clutch")).toBeVisible();
    await main.getByRole("link", { name: /Use in a new look/ }).click();
    await expect(button("Bag")).toHaveAttribute("aria-pressed", "true");
    await page.goto(f.origin + "/saved");
    await button("My outfits").click();
    await main.getByRole("link", { name: /Dinner date/ }).click();
    await expect(main.getByText("$46 left", { exact: true })).toBeVisible();
    await page.goto(f.origin + "/outfit-budget-calculator");
    await expect(main.getByText("$28 over budget")).toBeVisible();
    await button("Apply cheaper swaps").click();
    await expect(main.getByText("$2 left")).toBeVisible();
    await page.getByLabel("Total budget").fill("124.99");
    await main.getByRole("link", { name: /Use in Create/ }).click();
    await expect(page.getByLabel("Total budget")).toHaveValue("124.99");
    await expect(main.getByText(/Compare looks/)).toHaveCount(0);
    await page.goto(f.origin + "/create?start=photo");
    await page.locator('input[type="file"]').setInputFiles(photo);
    await expect(
      page.getByAltText("Your private outfit reference"),
    ).toBeVisible();
    await button("Plan with my photo").click();
    await expect(main.getByText("Add missing prices")).toBeVisible();
    await button("Remove photo").click();
    await expect(
      page.getByAltText("Your private outfit reference"),
    ).toHaveCount(0);
    expect(errors).toEqual([]);
    expect(f.errors).toEqual([]);
  } finally {
    await f.close();
  }
});

test("verified garments, account saves, one-time checkout, payment replay and a failed preview retry", async ({
  page,
}, info) => {
  const f = await startMerchantFixture({ outfit: true }),
    { db, origin, email, password } = f;
  const main = page.getByRole("main");
  const button = (name) => main.getByRole("button", { name, exact: true });
  const headers = { origin };
  const stripe = new Stripe("sk_test_offline");
  await page.route("https://catalog.fixture.com/**", (route) =>
    route.fulfill({ path: photo, contentType: "image/webp" }),
  );
  try {
    await db.query(
      "update profiles set stripe_customer_id='cus_fixture' where user_id=$1",
      [alice],
    );
    await page.goto(origin + "/create?start=photo");
    await page.locator('input[type="file"]').setInputFiles(photo);
    await expect(button("Analyze my outfit")).toBeDisabled();
    await page.getByRole("checkbox", { name: /permission/ }).check();
    await button("Analyze my outfit").click();
    await expect(main.getByText("Velvet dress", { exact: true })).toBeVisible();
    await expect(main.getByText("Estimate price")).toBeVisible();
    await page.goto(origin + "/login?next=/create");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await main.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(origin + "/create");
    for (const k of ["Shoes", "Bag", "Jewelry"]) await button(k).click();
    await page.getByLabel("Clothing size").fill("M");
    await button("Find my outfit").click();
    await expect(main.getByText(/In stock when checked/)).toBeVisible();
    await button("Save look").click();
    await expect(main.getByRole("status")).toContainText(
      "Saved to your account.",
    );
    const { draft } = (
      await db.query("select draft from outfit_saves where user_id=$1", [alice])
    ).rows[0];
    await button("Compare looks & try on · $7").click();
    await expect(button("Get Look Pass · $7")).toBeVisible();
    const checkout = () =>
      page.request.post(origin + "/api/outfits/pass", {
        data: { draft },
        headers,
      });
    const checkoutResponse = await checkout();
    expect(await checkoutResponse.json(), f.errors.join(" ")).toEqual({
      url: "https://checkout.stripe.com/offline",
    });
    expect((await checkout()).ok()).toBe(true);
    const id = draft.id,
      metadata = { app: "wearbrief_look_pass", pass_id: id, user_id: alice };
    const hook = async (
      payment_status,
      type = "checkout.session.completed",
    ) => {
      const data = JSON.stringify({
        type,
        created: Math.floor(Date.now() / 1000),
        livemode: false,
        data: {
          object: {
            id: "cs_fixture",
            metadata,
            customer: "cus_fixture",
            payment_intent: "pi_fixture",
            client_reference_id: alice,
            mode: "payment",
            currency: "usd",
            amount_subtotal: 700,
            amount_total: 700,
            payment_status,
            refunded: type === "charge.refunded",
          },
        },
      });
      const sig = stripe.webhooks.generateTestHeaderString({
        payload: data,
        secret: "whsec_offline",
      });
      const r = await page.request.post(origin + "/api/billing/webhook", {
        data,
        headers: {
          "stripe-signature": sig,
          "content-type": "application/json",
        },
      });
      expect(await r.json(), f.errors.join(" ")).toEqual({ received: true });
    };
    const pass = async () =>
      (await page.request.get(origin + "/api/outfits/pass?id=" + id)).json();
    await hook("unpaid", "checkout.session.async_payment_failed");
    expect(await pass()).toEqual({ status: "pending" });
    await hook("paid");
    expect((await pass()).looks).toHaveLength(3);
    await page.goto(origin + "/create?pass=" + id);
    if (info.project.name === "mobile") {
      await main.getByRole("button", { name: /Alternative 2/ }).click();
      await expect(main.getByRole("heading", { name: "Original" })).toHaveCount(
        0,
      );
    }
    await expect(
      main.getByRole("heading", { name: "Alternative 2" }),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath("pass.png"),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const submit = async () => {
      await page.getByLabel("Your portrait").setInputFiles(photo);
      await page.getByRole("checkbox", { name: /I agree/ }).check();
      await button("Use one preview").click();
    };
    await submit();
    await expect(main.getByRole("status")).toContainText("preview failed", {
      timeout: 12000,
    });
    await submit();
    await expect(main.getByAltText("Your AI garment preview")).toBeVisible({
      timeout: 12000,
    });
    await button("Remove preview").click();
    await expect(main.getByRole("status")).toContainText("removed");
    await hook("paid");
    expect((await pass()).previews.map((p) => p.state)).toEqual(["deleted"]);
    await submit();
    await expect(main.getByAltText("Your AI garment preview")).toBeVisible({
      timeout: 12000,
    });
    await expect(button("Use one preview")).toHaveCount(0);
    await hook("paid", "charge.refunded");
    expect(await pass()).toEqual({ status: "refunded" });
    expect(f.errors).toEqual([]);
  } finally {
    await f.close();
  }
});
