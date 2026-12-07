import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { schema, seedUsers, alice } from "./platform-fixture.mjs";
import { brandCheckout, brandStripe } from "../src/lib/brands/billing.ts";
import { readBrandWallet } from "../src/lib/brands/credits.ts";
import { POST as webhook } from "../src/app/api/brands/billing/webhook/route.ts";

test("H: a test checkout, unpaid notification and two signed paid deliveries produce exactly one wallet grant", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-15T09:00:00Z") });
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_SECRET_KEY: "fixture",
    NEXT_PUBLIC_APP_URL: "http://127.0.0.1:3000",
    STRIPE_BRANDS_SECRET_KEY: "sk_test_fixture",
    STRIPE_BRANDS_WEBHOOK_SECRET: "whsec_fixture",
    STRIPE_BRAND_LIFETIME_PRICE_ID: "price_flow",
    BRAND_STRIPE_LIVE_ENABLED: "false",
    BRAND_CHECKOUT_TEST_USER_IDS: alice,
  });
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(schema + seedUsers);
  const row = async (query, args) => (await db.query(query, args)).rows[0];
  const { id: workspace } = await row(
    "select brand_create_workspace($1,'Checkout fixture') id",
    [alice],
  );
  const key = randomUUID(),
    stripe = brandStripe(),
    price = {
      id: "price_flow",
      active: true,
      livemode: false,
      currency: "usd",
      type: "one_time",
      unit_amount: 9900,
      billing_scheme: "per_unit",
    };
  const line = {
    price,
    quantity: 1,
    amount_subtotal: 9900,
    amount_discount: 0,
    amount_tax: 0,
    amount_total: 9900,
  };
  let session;
  let submissions = 0;
  t.mock.method(
    Object.getPrototypeOf(stripe.prices),
    "retrieve",
    async () => price,
  );
  t.mock.method(
    Object.getPrototypeOf(stripe.checkout.sessions),
    "create",
    async (p) => {
      submissions++;
      session = {
        id: "cs_test_flow",
        metadata: p.metadata,
        client_reference_id: p.client_reference_id,
        mode: "payment",
        livemode: false,
        payment_status: "unpaid",
        currency: "usd",
        amount_subtotal: 9900,
        amount_total: 9900,
        total_details: { amount_discount: 0 },
        payment_intent: "pi_flow",
        customer: "cus_flow",
        expires_at: Math.floor(Date.now() / 1000) + 3500,
        url: "https://checkout.stripe.com/c/test-fixture",
      };
      return session;
    },
  );
  t.mock.method(
    Object.getPrototypeOf(stripe.checkout.sessions),
    "listLineItems",
    async () => ({ data: [line], has_more: false }),
  );
  t.mock.method(globalThis, "fetch", async (req, init) => {
    const url = new URL(req.url ?? req);
    assert.equal(url.hostname, "127.0.0.1");
    const p = url.pathname.split("/").at(-1);
    const body = init.body ? JSON.parse(init.body) : null;
    if (p === "brand_members")
      return Response.json({
        role: "owner",
        brand_workspaces: { owner_id: alice },
      });
    if (p === "brand_open_offer_order")
      return Response.json(
        (
          await row(
            "select brand_open_offer_order($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) o",
            [
              body.p_owner,
              body.p_workspace,
              body.p_key,
              body.p_offer,
              body.p_price,
              body.p_cents,
              body.p_generation,
              body.p_research,
              body.p_workspaces,
              body.p_live,
            ],
          )
        ).o,
      );
    if (p === "brand_checkout_orders") {
      if (url.searchParams.has("request_key")) {
        const saved = await db.query("select price_id,list_cents from brand_checkout_orders where owner_id=$1 and request_key=$2",
          [alice, url.searchParams.get("request_key").slice(3)]);
        return Response.json(saved.rows);
      }
      const id = url.searchParams.get("id").slice(3);
      if (init.method === "PATCH") {
        await db.query(
          "update brand_checkout_orders set session_id=$2,checkout_url=$3,checkout_expires=$4 where id=$1",
          [id, body.session_id, body.checkout_url, body.checkout_expires],
        );
        return new Response(null, { status: 204 });
      }
      return Response.json(
        await row("select * from brand_checkout_orders where id=$1", [id]),
      );
    }
    if (p === "brand_confirm_payment") {
      await db.query("select brand_confirm_payment($1,$2,$3,$4,$5,$6)", [
        body.p_order,
        body.p_session,
        body.p_intent,
        body.p_customer,
        body.p_paid,
        body.p_purchased,
      ]);
      return new Response(null, { status: 204 });
    }
    if (p === "brand_entitlements")
      return Response.json(
        (
          await db.query(
            "select * from brand_entitlements where owner_id=$1 and live_mode=false",
            [alice],
          )
        ).rows,
      );
    throw Error("Unmapped local fixture action: " + p);
  });
  const begin = () => brandCheckout({ id: alice }, workspace, "lifetime", key);
  const url = await begin();
  assert.equal(await begin(), url);
  assert.equal(submissions, 1);
  async function deliver(paid) {
    const body = JSON.stringify({
      id: "evt_flow",
      type: "checkout.session.completed",
      livemode: false,
      created: Math.floor(Date.now() / 1000),
      data: {
        object: { ...session, payment_status: paid ? "paid" : "unpaid" },
      },
    });
    const sig = stripe.webhooks.generateTestHeaderString({
      payload: body,
      secret: "whsec_fixture",
    });
    const out = await webhook(
      new Request("http://127.0.0.1/api/brands/billing/webhook", {
        method: "POST",
        headers: { "stripe-signature": sig },
        body,
      }),
    );
    assert.equal(out.status, 200);
  }
  await deliver(false);
  const owner = { id: alice, app_metadata: {} };
  const free = await readBrandWallet(workspace, owner);
  assert.equal(free.generation, 0);
  assert.equal(free.plan, null);
  const tester = { ...owner, email_confirmed_at: new Date().toISOString(), app_metadata: { wearbrief_test_access: true } };
  const testWallet = await readBrandWallet(workspace, tester);
  assert.equal(testWallet.plan, "max");
  assert.equal(testWallet.complimentary, true);
  assert.equal(testWallet.purchases.length, 0);
  assert.equal((await readBrandWallet(workspace, { ...tester, id: randomUUID() })).complimentary, false);
  await deliver(true);
  await deliver(true);
  const wallet = await readBrandWallet(workspace, owner);
  assert.deepEqual(
    [wallet.generation, wallet.research, wallet.purchases.length],
    [150, 100, 1],
  );
});
